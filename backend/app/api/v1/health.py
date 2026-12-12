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
from app.db.models import ApiUsageLog
from app.db.session import check_db_connectivity, get_db
from app.schemas.health import HealthStatusOut, QuotaSnapshotOut
from app.services.vector_service import VectorService

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthStatusOut)
def get_health(settings: Settings = Depends(get_settings)) -> HealthStatusOut:
    db_ok = check_db_connectivity(settings.DATABASE_URL)

    chroma_ok = False
    try:
        vec = VectorService(settings.chroma_root)
        _ = vec.collection.name
        chroma_ok = True
    except Exception:
        chroma_ok = False

    ffmpeg_ok = shutil.which("ffmpeg") is not None
    gemini_ok = bool(settings.GEMINI_API_KEY.strip())
    overall = "ok" if (db_ok and chroma_ok) else "degraded"

    return HealthStatusOut(
        status=overall,
        db="connected" if db_ok else "disconnected",
        chroma="connected" if chroma_ok else "disconnected",
        ffmpeg="available" if ffmpeg_ok else "unavailable",
        gemini_configured=gemini_ok,
        mode="live",
    )


@router.get("/usage/quota", response_model=QuotaSnapshotOut)
def get_usage_quota(
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> QuotaSnapshotOut:
    now = datetime.now(timezone.utc)
    one_min_ago = now - timedelta(minutes=1)
    one_day_ago = now - timedelta(days=1)

    rpm_used = int(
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
    tpm_used = int(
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

    return QuotaSnapshotOut(
        model=settings.GEMINI_MODEL,
        tier="Free Tier",
        rpm_used=rpm_used,
        rpm_limit=settings.GEMINI_FREE_RPM_LIMIT,
        rpd_used=rpd_used,
        rpd_limit=settings.GEMINI_FREE_RPD_LIMIT,
        tpm_used=tpm_used,
        tpm_limit=settings.GEMINI_FREE_TPM_LIMIT,
        cache_hit_rate=0.0,
        last_429_at=last_429,
    )
