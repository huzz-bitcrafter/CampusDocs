"""Conversation history and nested RAG query schemas matching frontend/src/types/api.ts."""

from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ConversationCreate(BaseModel):
    title: str | None = Field(default=None, max_length=200)


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    title: str
    created_at: datetime
    updated_at: datetime


class CitationOut(BaseModel):
    source_type: str | None = None
    start_sec: float | None = None
    end_sec: float | None = None
    index: int
    document_id: str
    file_name: str
    page_number: int
    chunk_id: str
    paragraph_id: str | None = None
    excerpt: str
    score: float


class AudioOverviewPayloadOut(BaseModel):
    artifact_id: str
    message_id: str | None
    voice_id: str | None = None
    voice_version: str | None = None
    status: Literal["pending", "generating", "ready", "failed"]
    script_text: str
    duration_estimate_sec: int
    source_count: int
    cached: bool
    created_at: datetime


class AudioVoiceOut(BaseModel):
    id: str
    label: str


class AudioVoicesOut(BaseModel):
    default_voice_id: str | None
    voices: list[AudioVoiceOut]


class WorkspaceAudioIn(BaseModel):
    focus: str = Field(default="", max_length=500)
    voice_id: str | None = Field(default=None, max_length=128)


class MessageOut(BaseModel):
    id: UUID
    conversation_id: UUID
    role: Literal["user", "assistant"]
    input_mode: Literal["text", "voice"]
    content: str
    citations: list[CitationOut] = Field(default_factory=list)
    insufficient_evidence: bool = False
    cached: bool = False
    helpful: Literal["up", "down"] | None = None
    audio_overview: AudioOverviewPayloadOut | None = None
    created_at: datetime


class QuerySelectedContextIn(BaseModel):
    document_id: str
    file_name: str
    page_number: int = Field(..., ge=1)
    excerpt: str = Field(..., min_length=1, max_length=4000)
    action: Literal["Explain", "Summarise", "Key Points"] | None = None


class QueryRequestIn(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000)
    input_mode: Literal["text", "voice"] = "text"
    selected_context: QuerySelectedContextIn | None = None


class QueryResponseOut(BaseModel):
    user_message: MessageOut
    assistant_message: MessageOut
    cached: bool
