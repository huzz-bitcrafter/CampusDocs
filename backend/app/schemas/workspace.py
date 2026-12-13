"""Workspace and customization schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class WorkspaceCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=160)
    subject_code: str = Field(default="SUB101", min_length=1, max_length=40)
    description: str = Field(default="", max_length=1000)


class WorkspaceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    subject_code: str | None = Field(default=None, min_length=1, max_length=40)
    description: str | None = Field(default=None, max_length=1000)
    cover_image_url: str | None = None
    use_custom_summary: bool | None = None
    custom_summary: str | None = Field(default=None, max_length=600)


class WorkspaceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    name: str
    subject_code: str
    description: str
    doc_count: int = 0
    max_docs: int = 50
    cover_image_url: str | None = None
    use_custom_summary: bool = False
    custom_summary: str | None = None
    created_at: datetime
    updated_at: datetime


class CoverUploadResponse(BaseModel):
    cover_image_url: str


class MediaArtifactOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    message_id: UUID | None = None
    artifact_type: str
    topic: str
    status: str
    pipeline_step: str
    duration_seconds: int
    citations: list[dict[str, Any]] = Field(default_factory=list)
    storyboard: list[dict[str, Any]] = Field(default_factory=list)
    download_url: str | None = None
    error_message: str | None = None
    created_at: datetime
