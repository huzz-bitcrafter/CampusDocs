"""Quiz, question, attempt, grading, and mistakes-to-flashcards schemas (C-08)."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class QuizCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    question_type: Literal["mcq", "true_false", "both"] = "mcq"
    time_limit_sec: int | None = Field(default=None, ge=30, le=7200)
    due_at: datetime | None = None


class QuizGenerateIn(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    question_count: int = Field(default=10, ge=1, le=75)
    question_type: Literal["mcq", "true_false", "both"] = "mcq"
    time_limit_sec: int | None = Field(default=None, ge=30, le=7200)
    focus: str = Field(default="", max_length=500)


class QuizQuestionCreate(BaseModel):
    qtype: Literal["mcq", "true_false"] = "mcq"
    prompt: str = Field(..., min_length=1, max_length=2000)
    options: list[str] = Field(..., min_length=2, max_length=6)
    correct_index: int = Field(..., ge=0, le=5)
    hint: str = Field(default="", max_length=1000)
    explanation: str = Field(default="", max_length=2000)


class QuizQuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    quiz_id: UUID
    sort_order: int
    qtype: Literal["mcq", "true_false"]
    prompt: str
    options_json: list[str]
    correct_index: int
    hint: str
    explanation: str
    citations_json: list[dict[str, Any]] = Field(default_factory=list)


class QuizOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workspace_id: UUID
    title: str
    difficulty: str
    question_type: str
    time_limit_sec: int | None = None
    due_at: datetime | None = None
    question_count: int
    status: str
    created_at: datetime
    updated_at: datetime


class QuizAttemptSubmitIn(BaseModel):
    answers: dict[str, int]


class QuizAttemptOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    quiz_id: UUID
    answers_json: dict[str, Any]
    score_correct: int
    score_total: int
    score_pct: float
    missed_question_ids_json: list[str]
    submitted_at: datetime | None = None
    created_at: datetime
