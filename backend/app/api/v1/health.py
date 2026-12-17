"""Health and Gemini free-tier quota endpoints."""

from __future__ import annotations

import shutil
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import get_current_user_id
from app.db.models import ApiUsageLog, Conversation, Message
from app.db.session import check_db_connectivity, get_db
from app.schemas.health import HealthStatusOut, QuotaSnapshotOut
from app.services.audio_service import is_piper_available
from app.services.llm_service import SlidingWindowRateLimiter, get_process_limiter
from app.services.vector_service import VectorService, get_vector_service

router = APIRouter(tags=["health"])


def get_rate_limiter(
    settings: Settings = Depends(get_settings),
) -> SlidingWindowRateLimiter:
    return get_process_limiter(settings)


@router.get("/health", response_model=HealthStatusOut)
def get_health(
    settings: Settings = Depends(get_settings),
    vec: VectorService = Depends(get_vector_service),
) -> HealthStatusOut:
    db_ok = check_db_connectivity(settings.DATABASE_URL)

    chroma_ok = False
    try:
        _ = vec.collection.name
        chroma_ok = True
    except Exception:
        chroma_ok = False

    ffmpeg_ok = shutil.which("ffmpeg") is not None
    piper_ok = is_piper_available(settings)
    gemini_ok = bool(settings.GEMINI_API_KEY.strip())
    overall = "ok" if (db_ok and chroma_ok) else "degraded"

    return HealthStatusOut(
        status=overall,
        db="connected" if db_ok else "disconnected",
        chroma="connected" if chroma_ok else "disconnected",
        ffmpeg="available" if ffmpeg_ok else "unavailable",
        piper="available" if piper_ok else "unavailable",
        gemini_configured=gemini_ok,
        mode="live",
    )


@router.get("/usage/quota", response_model=QuotaSnapshotOut)
def get_usage_quota(
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    limiter: SlidingWindowRateLimiter = Depends(get_rate_limiter),
) -> QuotaSnapshotOut:
    now = datetime.now(timezone.utc)
    one_min_ago = now - timedelta(minutes=1)
    one_day_ago = now - timedelta(days=1)

    db_rpm_used = int(
        db.scalar(
            select(func.count(ApiUsageLog.id)).where(
                ApiUsageLog.user_id == user_id,
                ApiUsageLog.created_at >= one_min_ago,
            )
        )
        or 0
    )
    rpd_used = int(
        db.scalar(
            select(func.count(ApiUsageLog.id)).where(
                ApiUsageLog.user_id == user_id,
                ApiUsageLog.created_at >= one_day_ago,
            )
        )
        or 0
    )
    db_tpm_used = int(
        db.scalar(
            select(
                func.coalesce(
                    func.sum(ApiUsageLog.prompt_tokens + ApiUsageLog.completion_tokens),
                    0,
                )
            ).where(
                ApiUsageLog.user_id == user_id,
                ApiUsageLog.created_at >= one_min_ago,
            )
        )
        or 0
    )
    last_429 = db.scalar(
        select(func.max(ApiUsageLog.created_at)).where(
            ApiUsageLog.user_id == user_id,
            ApiUsageLog.status_code == 429,
        )
    )

    total_assistant = int(
        db.scalar(
            select(func.count(Message.id))
            .join(Conversation, Message.conversation_id == Conversation.id)
            .where(
                Conversation.user_id == user_id,
                Message.role == "assistant",
            )
        )
        or 0
    )
    cached_assistant = int(
        db.scalar(
            select(func.count(Message.id))
            .join(Conversation, Message.conversation_id == Conversation.id)
            .where(
                Conversation.user_id == user_id,
                Message.role == "assistant",
                Message.cached.is_(True),
            )
        )
        or 0
    )
    cache_hit_rate = (
        round(cached_assistant / total_assistant, 4) if total_assistant > 0 else 0.0
    )

    limiter_rpm, limiter_tpm = limiter.snapshot()
    rpm_used = max(db_rpm_used, limiter_rpm)
    tpm_used = max(db_tpm_used, limiter_tpm)

    return QuotaSnapshotOut(
        model=settings.GEMINI_MODEL,
        tier="Free Tier",
        rpm_used=rpm_used,
        rpm_limit=settings.GEMINI_FREE_RPM_LIMIT,
        rpd_used=rpd_used,
        rpd_limit=settings.GEMINI_FREE_RPD_LIMIT,
        tpm_used=tpm_used,
        tpm_limit=settings.GEMINI_FREE_TPM_LIMIT,
        cache_hit_rate=cache_hit_rate,
        last_429_at=last_429,
    )
