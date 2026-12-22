"""Document management and page extraction schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    original_filename: str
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
    source_type: str
    display_name: str | None
    source_url: str | None


class DocumentSelectionUpdate(BaseModel):
    is_selected: bool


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
