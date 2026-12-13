"""Unit tests for AppError envelope, startup config validation, and JWT/bcrypt security."""

from __future__ import annotations

import pytest

from app.core.config import ConfigurationError, Settings, validate_runtime_settings
from app.core.errors import AppError
from app.db.session import _get_cached_engine
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)


def test_app_error_payload_matches_canonical_envelope() -> None:
    err = AppError(
        code="PDF_ENCRYPTED",
        message="This PDF is password-protected.",
        status_code=422,
        details={"filename": "unit3.pdf"},
    )
    assert err.status_code == 422
    assert err.to_payload() == {
        "error": {
            "code": "PDF_ENCRYPTED",
            "message": "This PDF is password-protected.",
            "details": {"filename": "unit3.pdf"},
        }
    }


def test_startup_fails_loudly_when_required_secrets_missing() -> None:
    bad_settings = Settings(_env_file=None, DATABASE_URL="", JWT_SECRET_KEY="", GEMINI_API_KEY="")
    with pytest.raises(ConfigurationError) as exc_info:
        validate_runtime_settings(bad_settings)
    msg = str(exc_info.value)
    assert "DATABASE_URL" in msg
    assert "JWT_SECRET_KEY" in msg
    assert "GEMINI_API_KEY" in msg


def test_startup_rejects_short_jwt_secret() -> None:
    short_jwt = Settings(
        _env_file=None,
        DATABASE_URL="sqlite:///./ok.db",
        JWT_SECRET_KEY="too-short",
        GEMINI_API_KEY="dummy",
    )
    with pytest.raises(ConfigurationError):
        validate_runtime_settings(short_jwt)


def test_password_hashing_and_jwt_access_refresh_roundtrip(test_settings: Settings) -> None:
    hashed = hash_password("SecurePass123!")
    assert hashed != "SecurePass123!"
    assert verify_password("SecurePass123!", hashed) is True
    assert verify_password("WrongPass!", hashed) is False

    uid = "11111111-1111-1111-1111-111111111111"
    access = create_access_token(uid, settings=test_settings)
    refresh = create_refresh_token(uid, settings=test_settings)

    access_claims = decode_token(access, expected_type="access", settings=test_settings)
    refresh_claims = decode_token(refresh, expected_type="refresh", settings=test_settings)
    assert access_claims["sub"] == uid
    assert refresh_claims["sub"] == uid

    with pytest.raises(AppError) as exc_info:
        decode_token(refresh, expected_type="access", settings=test_settings)
    assert exc_info.value.code == "AUTH_UNAUTHORIZED"


def test_cached_engine_reuses_pool_per_database_url(tmp_path) -> None:
    url = f"sqlite:///{(tmp_path / 'pool_check.db').as_posix()}"
    e1 = _get_cached_engine(url)
    e2 = _get_cached_engine(url)
    assert e1 is e2
    e1.dispose()
    _get_cached_engine.cache_clear()
