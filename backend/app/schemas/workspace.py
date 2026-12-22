"""Workspace and customization schemas."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, field_validator

WorkspaceIconKey = Literal[
    "scroll",
    "satellite",
    "rocket",
    "matrix",
    "clapper",
    "circuit",
    "waveform",
    "sigma",
]
FeaturedCoverVariant = Literal["networks", "dbms", "dsp", "os"]
PageType = Literal["document", "video", "notes", "flashcards", "quiz", "canvas", "slides"]
Visibility = Literal["private", "space", "shared"]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Subject = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Position = Annotated[int, Field(ge=0, le=2_147_483_647, strict=True)]


class SpaceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    # Only fields explicitly supplied in the patch are applied. Null can clear
    # an icon or home page, but must not be written to a required column.
    name: Name = Field(default=None)
    description: str = Field(default="", max_length=1000)
    icon: str | None = Field(default=None, min_length=1, max_length=32)
    is_open: bool = True
    is_default: bool = False
    home_workspace_id: UUID | None = None
    sort_order: Position = 0


class SpaceCreate(SpaceUpdate):
    name: Name


class SpaceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    name: str
    description: str
    icon: str | None
    is_open: bool
    is_default: bool
    home_workspace_id: UUID | None
    sort_order: int
    created_at: datetime
    updated_at: datetime


class WorkspaceFields(BaseModel):
    space_id: UUID | None = None
    parent_id: UUID | None = None
    sort_order: Position = 0
    page_type: PageType = "document"
    visibility: Visibility = "private"
    is_starred: bool = False
    is_locked: bool = False
    ai_enabled: bool = True
    due_at: AwareDatetime | None = None
    properties_json: dict[str, Any] = Field(default_factory=dict)
    last_opened_at: AwareDatetime | None = None

    @field_validator("due_at", "last_opened_at")
    @classmethod
    def _as_utc(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        # Write UTC before SQLite drops the timezone and restore it on reads.
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


class WorkspaceCreate(WorkspaceFields):
    name: Name
    subject_code: Subject = "SUB101"
    description: str = Field(default="", max_length=1000)
    icon: WorkspaceIconKey | None = None


class WorkspaceUpdate(WorkspaceFields):
    name: Name = Field(default=None)
    subject_code: Subject = "SUB101"
    description: str = Field(default="", max_length=1000)
    icon: WorkspaceIconKey | None = None
    is_featured: bool = False
    is_archived: bool = False
    publisher: str | None = Field(default=None, max_length=160)
    cover_variant: FeaturedCoverVariant | None = None
    linked_workspace_id: str | None = Field(default=None, max_length=64)
    cover_image_url: str | None = None
    use_custom_summary: bool = False
    custom_summary: str | None = Field(default=None, max_length=600)


class WorkspaceOut(WorkspaceFields):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    name: str
    subject_code: str
    description: str
    doc_count: int = 0
    max_docs: int = 50
    icon: WorkspaceIconKey | None = None
    is_featured: bool = False
    is_archived: bool = False
    publisher: str | None = None
    cover_variant: FeaturedCoverVariant | None = None
    linked_workspace_id: str | None = None
    cover_image_url: str | None = None
    use_custom_summary: bool = False
    custom_summary: str | None = None
    # SQLite does not retain timezone information on reads.
    due_at: datetime | None = None
    last_opened_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class HomeCounts(BaseModel):
    pages: int
    spaces: int
    files: int


class HomeSummaryOut(BaseModel):
    recent: list[WorkspaceOut]
    counts: HomeCounts


class CoverUploadResponse(BaseModel):
    cover_image_url: str


class MediaArtifactOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    message_id: UUID | None = None
    artifact_type: str
    voice_id: str | None = None
    voice_version: str | None = None
    topic: str
    status: str
    pipeline_step: str
    duration_seconds: int
    citations: list[dict[str, Any]] = Field(default_factory=list)
    storyboard: list[dict[str, Any]] = Field(default_factory=list)
    download_url: str | None = None
    error_message: str | None = None
    created_at: datetime


class ExplainerVideoCreateIn(BaseModel):
    topic: str = Field(..., min_length=1, max_length=255)
    message_id: UUID | None = None
    conversation_id: UUID | None = None
