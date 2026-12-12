"""Password hashing and JWT Bearer authentication (OQ#4 resolved)."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from passlib.context import CryptContext

from app.core.config import Settings, get_settings
from app.core.errors import AppError

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    return pwd_context.verify(plain_password, password_hash)


def _build_token(
    subject: str,
    token_type: str,
    expires_delta: timedelta,
    settings: Settings,
) -> str:
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": subject,
        "type": token_type,
        "iat": int(now.timestamp()),
        "exp": int((now + expires_delta).timestamp()),
        "jti": str(uuid.uuid4()),
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_access_token(user_id: str, settings: Settings | None = None) -> str:
    cfg = settings or get_settings()
    return _build_token(
        subject=user_id,
        token_type="access",
        expires_delta=timedelta(minutes=cfg.ACCESS_TOKEN_EXPIRE_MINUTES),
        settings=cfg,
    )


def create_refresh_token(user_id: str, settings: Settings | None = None) -> str:
    cfg = settings or get_settings()
    return _build_token(
        subject=user_id,
        token_type="refresh",
        expires_delta=timedelta(days=cfg.REFRESH_TOKEN_EXPIRE_DAYS),
        settings=cfg,
    )


def decode_token(
    token: str,
    expected_type: str = "access",
    settings: Settings | None = None,
) -> dict[str, Any]:
    cfg = settings or get_settings()
    try:
        payload = jwt.decode(
            token,
            cfg.JWT_SECRET_KEY,
            algorithms=[cfg.JWT_ALGORITHM],
        )
    except jwt.PyJWTError as exc:
        raise AppError(
            code="AUTH_UNAUTHORIZED",
            message="Invalid or expired authentication token.",
            status_code=401,
        ) from exc

    if payload.get("type") != expected_type or not payload.get("sub"):
        raise AppError(
            code="AUTH_UNAUTHORIZED",
            message="Invalid token type or subject.",
            status_code=401,
        )
    return payload


def get_current_user_id(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> uuid.UUID:
    """FastAPI dependency enforcing Authorization: Bearer <access_token>."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AppError(
            code="AUTH_UNAUTHORIZED",
            message="Authentication credentials were not provided.",
            status_code=401,
        )
    payload = decode_token(credentials.credentials, expected_type="access", settings=settings)
    try:
        return uuid.UUID(str(payload["sub"]))
    except ValueError as exc:
        raise AppError(
            code="AUTH_UNAUTHORIZED",
            message="Malformed subject in authentication token.",
            status_code=401,
        ) from exc
