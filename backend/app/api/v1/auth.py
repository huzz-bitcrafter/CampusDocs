"""Authentication router (JWT Bearer HS256 per OQ#4)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_current_user_id,
    hash_password,
    verify_password,
)
from app.db.models import User
from app.db.session import get_db
from app.schemas.auth import (
    AuthResponse,
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    UserOut,
    UserUpdate,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthResponse:
    email_norm = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == email_norm))
    if existing is not None:
        raise AppError(
            code="AUTH_EMAIL_EXISTS",
            message="An account with this email already exists.",
            status_code=409,
        )

    user = User(
        email=email_norm,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return AuthResponse(
        user=UserOut.model_validate(user),
        access_token=create_access_token(str(user.id), settings=settings),
        refresh_token=create_refresh_token(str(user.id), settings=settings),
    )


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthResponse:
    email_norm = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email_norm))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise AppError(
            code="AUTH_UNAUTHORIZED",
            message="Invalid email or password.",
            status_code=401,
        )

    return AuthResponse(
        user=UserOut.model_validate(user),
        access_token=create_access_token(str(user.id), settings=settings),
        refresh_token=create_refresh_token(str(user.id), settings=settings),
    )


@router.post("/refresh", response_model=AuthResponse)
def refresh_tokens(
    payload: RefreshRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthResponse:
    claims = decode_token(payload.refresh_token, expected_type="refresh", settings=settings)
    user = db.get(User, uuid.UUID(str(claims["sub"])))
    if user is None:
        raise AppError(
            code="AUTH_UNAUTHORIZED",
            message="User account no longer exists.",
            status_code=401,
        )
    return AuthResponse(
        user=UserOut.model_validate(user),
        access_token=create_access_token(str(user.id), settings=settings),
        refresh_token=create_refresh_token(str(user.id), settings=settings),
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout() -> None:
    return None


def _current_user(db: Session, user_id: uuid.UUID) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise AppError(
            code="AUTH_UNAUTHORIZED",
            message="Authenticated user not found.",
            status_code=401,
        )
    return user


@router.get("/me", response_model=UserOut)
def read_current_user(
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> UserOut:
    return UserOut.model_validate(_current_user(db, user_id))


@router.patch("/me", response_model=UserOut)
def update_current_user(
    payload: UserUpdate,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> UserOut:
    user = _current_user(db, user_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        if field == "default_chat_settings_json" and value is not None:
            value = {**(user.default_chat_settings_json or {}), **value}
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)
