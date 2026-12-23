"""Conversation history and nested RAG query schemas matching frontend/src/types/api.ts."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

ChatModeLiteral = Literal["sources", "web", "hybrid", "general"]
GroundingStatusLiteral = Literal[
    "sources_only",
    "web_only",
    "sources_and_web",
    "general_fallback",
    "web_no_results",
]


class ChatModelOptionOut(BaseModel):
    id: str
    label: str


class ChatSettingsIn(BaseModel):
    role: Literal["default", "learning_guide", "concise_tutor", "custom"] = "default"
    length: Literal["default", "shorter", "longer"] = "default"
    custom_instructions: str = Field(default="", max_length=12000)


class WebCitationOut(BaseModel):
    index: int
    title: str
    url: str
    domain: str
    snippet: str = ""


class ConversationCreate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    chat_mode: ChatModeLiteral | None = None
    model_name: str | None = Field(default=None, max_length=64)


class ConversationUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    chat_mode: ChatModeLiteral | None = None
    model_name: str | None = Field(default=None, max_length=64)
    chat_settings_json: ChatSettingsIn | None = None


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    title: str
    chat_mode: ChatModeLiteral = "hybrid"
    model_name: str | None = None
    chat_settings_json: dict[str, Any] = Field(default_factory=dict)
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


class MessageFeedbackIn(BaseModel):
    helpful: Literal["up", "down"] | None = None


class MessageOut(BaseModel):
    id: UUID
    conversation_id: UUID
    role: Literal["user", "assistant"]
    input_mode: Literal["text", "voice"]
    chat_mode: ChatModeLiteral = "sources"
    grounding_status: GroundingStatusLiteral | None = None
    content: str
    citations: list[CitationOut] = Field(default_factory=list)
    web_citations: list[WebCitationOut] = Field(default_factory=list)
    search_queries: list[str] = Field(default_factory=list)
    mentioned_doc_ids: list[str] = Field(default_factory=list)
    model_name: str | None = None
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
    chat_mode: ChatModeLiteral | None = None
    model_name: str | None = Field(default=None, max_length=64)
    chat_settings: ChatSettingsIn | None = None
    mentioned_document_ids: list[UUID] | None = None
    source_ranges: dict[str, dict[str, Any]] | None = None
    quiz_context: dict[str, Any] | None = None


class QueryResponseOut(BaseModel):
    user_message: MessageOut
    assistant_message: MessageOut
    cached: bool
