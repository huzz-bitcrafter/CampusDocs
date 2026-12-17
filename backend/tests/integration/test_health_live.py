"""Live connectivity and Alembic schema integration test against root .env."""

from __future__ import annotations

from dotenv import dotenv_values
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import inspect

from app.core.config import REPO_ROOT, Settings
from app.db.session import create_db_engine
from app.main import create_app

EXPECTED_TABLES = {
    "users",
    "workspaces",
    "documents",
    "document_pages",
    "conversations",
    "messages",
    "media_artifacts",
    "api_usage_logs",
}


def test_health_live_payload_and_schema_tables() -> None:
    env_path = REPO_ROOT / ".env"
    if not env_path.exists():
        pytest.skip("Root .env is required for live health connectivity verification.")

    raw_env = {k: v for k, v in dotenv_values(env_path).items() if v is not None}
    live_settings = Settings(_env_file=None, **raw_env)

    engine = create_db_engine(live_settings.DATABASE_URL)
    try:
        tables = set(inspect(engine).get_table_names())
    finally:
        engine.dispose()
    assert EXPECTED_TABLES.issubset(tables)

    app = create_app(settings_override=live_settings)
    with TestClient(app) as tc:
        res = tc.get("/api/v1/health")

    assert res.status_code == 200
    body = res.json()
    assert set(body.keys()) == {
        "status",
        "db",
        "chroma",
        "ffmpeg",
        "piper",
        "gemini_configured",
        "mode",
    }
    assert body["status"] == "ok"
    assert body["db"] == "connected"
    assert body["chroma"] == "connected"
    assert body["ffmpeg"] in ("available", "simulated", "unavailable")
    assert body["piper"] in ("available", "unavailable", "simulated")
    assert body["gemini_configured"] is True
    assert body["mode"] == "live"


def test_cors_preflight_allows_localhost_3000_and_5173() -> None:
    env_path = REPO_ROOT / ".env"
    if not env_path.exists():
        pytest.skip("Root .env is required for live CORS configuration verification.")

    raw_env = {k: v for k, v in dotenv_values(env_path).items() if v is not None}
    live_settings = Settings(_env_file=None, **raw_env)
    app = create_app(settings_override=live_settings)

    with TestClient(app) as tc:
        for origin in ("http://localhost:3000", "http://localhost:5173"):
            preflight = tc.options(
                "/api/v1/health",
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": "GET",
                    "Access-Control-Request-Headers": "authorization,content-type",
                },
            )
            assert preflight.status_code == 200
            assert preflight.headers.get("access-control-allow-origin") == origin
            assert preflight.headers.get("access-control-allow-credentials") == "true"

            get_res = tc.get("/api/v1/health", headers={"Origin": origin})
            assert get_res.status_code == 200
            assert get_res.headers.get("access-control-allow-origin") == origin
