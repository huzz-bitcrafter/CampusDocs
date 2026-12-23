"""Flashcard deck, card, generation, FSRS review, and stats schemas (C-07)."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class FlashcardDeckCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: str = Field(default="", max_length=2000)
    due_at: datetime | None = None


class FlashcardDeckUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    due_at: datetime | None = None


class FlashcardDeckOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    title: str
    description: str = ""
    due_at: datetime | None = None
    card_count: int = 0
    due_count: int = 0
    status: str = "ready"
    created_at: datetime
    updated_at: datetime


class FlashcardCreate(BaseModel):
    card_type: Literal["basic", "cloze"] = "basic"
    front: str = Field(..., min_length=1, max_length=4000)
    back: str = Field(..., min_length=1, max_length=4000)
    explanation: str = Field(default="", max_length=2000)
    tags: list[str] = Field(default_factory=list)


class FlashcardUpdate(BaseModel):
    card_type: Literal["basic", "cloze"] | None = None
    front: str | None = Field(default=None, min_length=1, max_length=4000)
    back: str | None = Field(default=None, min_length=1, max_length=4000)
    explanation: str | None = Field(default=None, max_length=2000)
    tags: list[str] | None = None


class FlashcardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    deck_id: UUID
    workspace_id: UUID
    card_type: Literal["basic", "cloze"]
    front: str
    back: str
    explanation: str = ""
    citations_json: list[dict[str, Any]] = Field(default_factory=list)
    tags_json: list[str] = Field(default_factory=list)
    state: Literal["new", "learning", "review", "relearning"]
    stability: float
    difficulty: float
    elapsed_days: int
    scheduled_days: int
    reps: int
    lapses: int
    bucket: str = "new"
    due_at: datetime
    last_reviewed_at: datetime | None = None
    created_at: datetime


class FlashcardGenerateIn(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    card_count: int = Field(default=10, ge=1, le=75)
    card_type: Literal["basic", "cloze", "mixed"] = "basic"
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    focus: str = Field(default="", max_length=500)


class FlashcardReviewIn(BaseModel):
    rating: int = Field(..., ge=1, le=4)


class FlashcardStatsOut(BaseModel):
    daily_goal: int
    reviewed_today: int
    streak_days: int
    due_now: int
    buckets: dict[str, int]
    heatmap: dict[str, int]
