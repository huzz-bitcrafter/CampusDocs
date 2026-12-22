"""Authentication request and response schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    full_name: str = Field(..., min_length=1, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


class ChatPreferences(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["default", "learning_guide", "custom"] = "default"
    length: Literal["shorter", "default", "longer"] = "default"
    custom_instructions: str = Field(default="", max_length=12000)
    mode: Literal["sources", "web", "general", "hybrid"] = "sources"


class UserUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    full_name: str = Field(default=None, min_length=1, max_length=255)
    department: str | None = Field(default=None, max_length=255)
    semester: str | None = Field(default=None, max_length=120)
    default_chat_settings_json: ChatPreferences | None = None
    daily_flashcard_goal: int = Field(default=50, ge=1, le=1000, strict=True)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: str
    full_name: str
    department: str | None = None
    semester: str | None = None
    default_chat_settings_json: dict[str, Any] | None = None
    daily_flashcard_goal: int = 50
    created_at: datetime


class AuthResponse(BaseModel):
    user: UserOut
    access_token: str
    refresh_token: str
