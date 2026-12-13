"""Integration tests for T10 GET /api/v1/usage/quota telemetry + limiter + cache hit rate."""

from __future__ import annotations

from typing import Generator
import uuid

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.v1.health import get_rate_limiter
from app.core.config import Settings, get_settings
from app.db.models import ApiUsageLog, Conversation, Message, User, Workspace
from app.db.session import get_db
from app.main import create_app
from app.services.llm_service import SlidingWindowRateLimiter


def test_quota_snapshot_reflects_usage_logs_limiter_and_cache_hit_rate(
    test_settings: Settings,
    db_session: Session,
) -> None:
    limiter = SlidingWindowRateLimiter(rpm_limit=15, tpm_limit=250_000)
    application = create_app(settings_override=test_settings)

    def _override_db() -> Generator[Session, None, None]:
        yield db_session

    application.dependency_overrides[get_db] = _override_db
    application.dependency_overrides[get_settings] = lambda: test_settings
    application.dependency_overrides[get_rate_limiter] = lambda: limiter

    with TestClient(application) as tc:
        reg = tc.post(
            "/api/v1/auth/register",
            json={
                "email": "quota_user@campus.edu",
                "full_name": "Quota User",
                "password": "Password123!",
            },
        )
        assert reg.status_code == 201
        token = reg.json()["access_token"]
        user_id = uuid.UUID(reg.json()["user"]["id"])
        headers = {"Authorization": f"Bearer {token}"}

        ws = Workspace(user_id=user_id, name="CN", subject_code="EC701")
        db_session.add(ws)
        db_session.commit()
        db_session.refresh(ws)

        conv = Conversation(workspace_id=ws.id, user_id=user_id, title="Quota Conv")
        db_session.add(conv)
        db_session.commit()
        db_session.refresh(conv)

        # Seed 2 assistant messages (1 cold, 1 cached) => cache_hit_rate = 0.5
        db_session.add_all(
            [
                Message(
                    conversation_id=conv.id,
                    role="assistant",
                    input_mode="text",
                    content="Cold answer [1]",
                    cached=False,
                ),
                Message(
                    conversation_id=conv.id,
                    role="assistant",
                    input_mode="text",
                    content="Cached answer [1]",
                    cached=True,
                ),
            ]
        )

        # Seed 2 ApiUsageLog entries (one 200, one 429) + 1 in-flight limiter event
        db_session.add_all(
            [
                ApiUsageLog(
                    user_id=user_id,
                    workspace_id=ws.id,
                    endpoint="/query",
                    gemini_model="gemini-3.5-flash-lite",
                    status_code=200,
                    prompt_tokens=300,
                    completion_tokens=60,
                    latency_ms=420,
                ),
                ApiUsageLog(
                    user_id=user_id,
                    workspace_id=ws.id,
                    endpoint="/query",
                    gemini_model="gemini-3.5-flash-lite",
                    status_code=429,
                    prompt_tokens=150,
                    completion_tokens=0,
                    latency_ms=80,
                ),
            ]
        )
        db_session.commit()

        # Also exercise live limiter window exceeding DB count (3 events, 900 tokens)
        limiter.acquire(300)
        limiter.acquire(300)
        limiter.acquire(300)

        res = tc.get("/api/v1/usage/quota", headers=headers)
        assert res.status_code == 200
        body = res.json()
        assert set(body.keys()) == {
            "model",
            "tier",
            "rpm_used",
            "rpm_limit",
            "rpd_used",
            "rpd_limit",
            "tpm_used",
            "tpm_limit",
            "cache_hit_rate",
            "last_429_at",
        }
        assert body["model"] == "gemini-3.5-flash-lite"
        assert body["tier"] == "Free Tier"
        assert body["rpm_used"] == 3
        assert body["rpd_used"] == 2
        assert body["tpm_used"] == 900
        assert body["cache_hit_rate"] == 0.5
        assert body["last_429_at"] is not None
