"""C-09 editable slide deck CRUD and single-slide remix routes."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import get_current_user_id
from app.db.models import SlideDeck
from app.db.session import get_db
from app.services.workspace_tree import require_owned_workspace, require_unlocked

router = APIRouter(prefix="/workspaces/{wid}/slide-decks", tags=["slides"])


class SlideDeckCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    theme_key: str = Field(default="slate", pattern="^(slate|academic_light|midnight|editorial)$")
    slides_json: list[dict[str, Any]] = Field(default_factory=list)


class SlideDeckUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    theme_key: str | None = Field(default=None, pattern="^(slate|academic_light|midnight|editorial)$")
    slides_json: list[dict[str, Any]] | None = None


class SlideDeckOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    workspace_id: uuid.UUID
    title: str
    theme_key: str
    slides_json: list[dict[str, Any]]
    citations_json: list[dict[str, Any]]
    media_artifact_id: uuid.UUID | None = None
    status: str
    created_at: datetime
    updated_at: datetime


class SlideRemixIn(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    bullets: list[str] | None = None
    layout_variant: str | None = Field(default=None, max_length=32)


def _get_deck(db: Session, wid: uuid.UUID, sid: uuid.UUID) -> SlideDeck:
    deck = db.scalar(select(SlideDeck).where(SlideDeck.id == sid, SlideDeck.workspace_id == wid))
    if deck is None:
        raise AppError("SLIDE_DECK_NOT_FOUND", "Slide deck not found.", 404)
    return deck


@router.get("", response_model=list[SlideDeckOut])
def list_slide_decks(wid: uuid.UUID, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    require_owned_workspace(wid, user_id, db)
    rows = db.scalars(select(SlideDeck).where(SlideDeck.workspace_id == wid).order_by(SlideDeck.updated_at.desc())).all()
    return [SlideDeckOut.model_validate(r) for r in rows]


@router.post("", response_model=SlideDeckOut, status_code=status.HTTP_201_CREATED)
def create_slide_deck(wid: uuid.UUID, payload: SlideDeckCreate, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    require_unlocked(require_owned_workspace(wid, user_id, db))
    now = datetime.now(timezone.utc)
    deck = SlideDeck(
        id=uuid.uuid4(), workspace_id=wid, title=payload.title.strip(),
        theme_key=payload.theme_key, slides_json=list(payload.slides_json),
        citations_json=[], status="ready", created_at=now, updated_at=now,
    )
    db.add(deck)
    db.commit()
    db.refresh(deck)
    return SlideDeckOut.model_validate(deck)


@router.get("/{sid}", response_model=SlideDeckOut)
def get_slide_deck(wid: uuid.UUID, sid: uuid.UUID, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    require_owned_workspace(wid, user_id, db)
    return SlideDeckOut.model_validate(_get_deck(db, wid, sid))


@router.patch("/{sid}", response_model=SlideDeckOut)
def update_slide_deck(wid: uuid.UUID, sid: uuid.UUID, payload: SlideDeckUpdate, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    require_unlocked(require_owned_workspace(wid, user_id, db))
    deck = _get_deck(db, wid, sid)
    if payload.title is not None:
        deck.title = payload.title.strip()
    if payload.theme_key is not None:
        deck.theme_key = payload.theme_key
    if payload.slides_json is not None:
        deck.slides_json = list(payload.slides_json)
    deck.updated_at = datetime.now(timezone.utc)
    db.add(deck)
    db.commit()
    db.refresh(deck)
    return SlideDeckOut.model_validate(deck)


@router.post("/{sid}/slides/{idx}/remix", response_model=SlideDeckOut)
def remix_slide(wid: uuid.UUID, sid: uuid.UUID, idx: int, payload: SlideRemixIn, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    require_unlocked(require_owned_workspace(wid, user_id, db))
    deck = _get_deck(db, wid, sid)
    slides = list(deck.slides_json or [])
    if idx < 0 or idx >= len(slides):
        raise AppError("SLIDE_NOT_FOUND", "Slide index out of bounds.", 404)
    slide = dict(slides[idx])
    if payload.title is not None:
        slide["title"] = payload.title.strip()
    if payload.bullets is not None:
        slide["bullets"] = list(payload.bullets)
    if payload.layout_variant is not None:
        slide["layout_variant"] = payload.layout_variant
    slides[idx] = slide
    deck.slides_json = slides
    deck.updated_at = datetime.now(timezone.utc)
    db.add(deck)
    db.commit()
    db.refresh(deck)
    return SlideDeckOut.model_validate(deck)


@router.delete("/{sid}", status_code=status.HTTP_204_NO_CONTENT)
def delete_slide_deck(wid: uuid.UUID, sid: uuid.UUID, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    require_unlocked(require_owned_workspace(wid, user_id, db))
    db.delete(_get_deck(db, wid, sid))
    db.commit()
    return None
