"""Document management and page extraction schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class PageRange(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    page_start: int = Field(ge=1)
    page_end: int = Field(ge=1)


class TimeRange(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)

    start_sec: float = Field(ge=0)
    end_sec: float = Field(gt=0)


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    original_filename: str
    source_type: str
    display_name: str | None
    source_url: str | None
    external_id: str | None = None
    duration_seconds: int | None = None
    scope_range_json: PageRange | TimeRange | None = None
    file_size_bytes: int
    page_count: int
    status: str
    indexing_progress: int = 0
    is_selected: bool
    error_code: str | None = None
    error_message: str | None = None
    chunk_count: int
    created_at: datetime
    indexed_at: datetime | None = None


class FileOut(DocumentOut):
    workspace_name: str


class DocumentSelectionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    # Only apply fields in model_fields_set. Null clears a rename or range.
    is_selected: bool = Field(default=None, strict=True)
    display_name: str | None = Field(default=None, min_length=1, max_length=255, pattern=r"^[^\x00-\x1f\x7f]+$")
    scope_range_json: PageRange | TimeRange | None = None


class SourceURLIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    url: str
    transcript: str | None = None


SegmentKind = Literal["transcript", "chapter"]


class SourceSegmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    document_id: UUID
    segment_kind: SegmentKind
    start_sec: float
    end_sec: float
    title: str | None
    text: str
    summary: str | None
    sort_order: int
    created_at: datetime


class SourceSegmentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    id: UUID
    text: str = Field(min_length=1, max_length=4000, pattern=r"^[^\x00-\x1f\x7f-\x9f]+$")


class DocumentParagraphOut(BaseModel):
    id: str
    heading: str | None = None
    text: str


class DocumentPageOut(BaseModel):
    document_id: UUID
    file_name: str
    page_number: int
    total_pages: int
    section_title: str
    course_header: str
    quality_flag: Literal["ok", "sparse"]
    cleaned_text: str
    paragraphs: list[DocumentParagraphOut] = Field(default_factory=list)


class UploadRejectionOut(BaseModel):
    filename: str
    error_code: str
    error_message: str


class UploadResponseOut(BaseModel):
    uploaded: list[DocumentOut]
    rejected: list[UploadRejectionOut]
