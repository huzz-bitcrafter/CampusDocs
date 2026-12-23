"""Persistent study notes and summary schemas (C-06)."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

NoteKind = Literal["note", "summary", "study_guide", "briefing_doc", "faq"]
SummaryLengthPreset = Literal["brief", "standard", "detailed", "custom"]


class StudyNoteCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    note_kind: NoteKind = "note"
    blocks_json: list[dict[str, Any]] = Field(default_factory=list)
    markdown: str | None = Field(default=None, max_length=200_000)
    citations_json: list[dict[str, Any]] = Field(default_factory=list)


class StudyNoteUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    blocks_json: list[dict[str, Any]] | None = None
    markdown: str | None = Field(default=None, max_length=200_000)


class SummaryGenerateIn(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    length_preset: SummaryLengthPreset = "standard"
    custom_words: int | None = Field(default=None, ge=50, le=3000)
    focus: str = Field(default="", max_length=500)
    source_ranges: dict[str, dict[str, Any]] | None = None
    version_group_id: UUID | None = None


class NoteIndexToggleIn(BaseModel):
    enabled: bool


class StudyNoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    note_kind: NoteKind
    title: str
    blocks_json: list[dict[str, Any]] = Field(default_factory=list)
    markdown_mirror: str = ""
    citations_json: list[dict[str, Any]] = Field(default_factory=list)
    generation_config_json: dict[str, Any] = Field(default_factory=dict)
    version_group_id: UUID | None = None
    version_number: int = 1
    status: Literal["generating", "ready", "failed"] = "ready"
    error_message: str | None = None
    indexed_document_id: UUID | None = None
    created_at: datetime
    updated_at: datetime
