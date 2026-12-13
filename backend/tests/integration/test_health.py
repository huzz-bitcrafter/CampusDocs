"""Integration tests for /api/v1/health, /api/v1/usage/quota, and fail-loudly boot."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.core.config import ConfigurationError, Settings
from app.main import create_app


def test_health_endpoint_boots_cleanly(client: TestClient) -> None:
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] in ("ok", "degraded")
    assert body["db"] == "connected"
    assert body["chroma"] == "connected"
    assert body["ffmpeg"] in ("available", "unavailable")
    assert body["gemini_configured"] is True
    assert body["mode"] == "live"


def test_app_lifespan_fails_loudly_without_env() -> None:
    bad = Settings(_env_file=None, DATABASE_URL="", JWT_SECRET_KEY="", GEMINI_API_KEY="")
    app = create_app(settings_override=bad)
    with pytest.raises(ConfigurationError):
        with TestClient(app):
            pass


def test_quota_endpoint_requires_auth_and_returns_snapshot(client: TestClient) -> None:
    unauth = client.get("/api/v1/usage/quota")
    assert unauth.status_code == 401
    assert unauth.json()["error"]["code"] == "AUTH_UNAUTHORIZED"

    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "ananya@campus.edu",
            "full_name": "Ananya Sharma",
            "password": "password123",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]

    res = client.get("/api/v1/usage/quota", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    body = res.json()
    assert body["model"] == "gemini-3.5-flash-lite"
    assert body["tier"] == "Free Tier"
    assert body["rpm_limit"] == 15
