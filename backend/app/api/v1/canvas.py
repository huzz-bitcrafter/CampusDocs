"""C-13 spatial canvas persistence with optimistic version conflict checking."""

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
from app.db.models import CanvasDoc
from app.db.session import get_db
from app.services.workspace_tree import require_owned_workspace, require_unlocked

router = APIRouter(prefix="/workspaces/{wid}/canvas", tags=["canvas"])


class CanvasCreate(BaseModel):
    title: str = Field(default="Canvas", min_length=1, max_length=255)
    nodes_json: list[dict[str, Any]] = Field(default_factory=list)
    edges_json: list[dict[str, Any]] = Field(default_factory=list)
    viewport_json: dict[str, Any] = Field(default_factory=dict)


class CanvasUpdate(BaseModel):
    version: int = Field(..., ge=1)
    title: str | None = Field(default=None, min_length=1, max_length=255)
    nodes_json: list[dict[str, Any]] | None = None
    edges_json: list[dict[str, Any]] | None = None
    viewport_json: dict[str, Any] | None = None


class CanvasOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    workspace_id: uuid.UUID
    title: str
    nodes_json: list[dict[str, Any]]
    edges_json: list[dict[str, Any]]
    viewport_json: dict[str, Any]
    version: int
    created_at: datetime
    updated_at: datetime


@router.get("", response_model=list[CanvasOut])
def list_canvases(wid: uuid.UUID, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    require_owned_workspace(wid, user_id, db)
    rows = db.scalars(select(CanvasDoc).where(CanvasDoc.workspace_id == wid).order_by(CanvasDoc.updated_at.desc())).all()
    return [CanvasOut.model_validate(r) for r in rows]


@router.post("", response_model=CanvasOut, status_code=status.HTTP_201_CREATED)
def create_canvas(wid: uuid.UUID, payload: CanvasCreate, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    require_unlocked(require_owned_workspace(wid, user_id, db))
    now = datetime.now(timezone.utc)
    doc = CanvasDoc(
        id=uuid.uuid4(), workspace_id=wid, title=payload.title.strip(),
        nodes_json=list(payload.nodes_json), edges_json=list(payload.edges_json),
        viewport_json=dict(payload.viewport_json), version=1, created_at=now, updated_at=now,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return CanvasOut.model_validate(doc)


@router.patch("/{cid}", response_model=CanvasOut)
def update_canvas(wid: uuid.UUID, cid: uuid.UUID, payload: CanvasUpdate, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    require_unlocked(require_owned_workspace(wid, user_id, db))
    doc = db.scalar(select(CanvasDoc).where(CanvasDoc.id == cid, CanvasDoc.workspace_id == wid))
    if doc is None:
        raise AppError("CANVAS_NOT_FOUND", "Canvas not found.", 404)
    if doc.version != payload.version:
        raise AppError("VERSION_CONFLICT", "Canvas was updated by another session. Reload before saving.", 409)
    if payload.title is not None:
        doc.title = payload.title.strip()
    if payload.nodes_json is not None:
        doc.nodes_json = list(payload.nodes_json)
    if payload.edges_json is not None:
        doc.edges_json = list(payload.edges_json)
    if payload.viewport_json is not None:
        doc.viewport_json = dict(payload.viewport_json)
    doc.version += 1
    doc.updated_at = datetime.now(timezone.utc)
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return CanvasOut.model_validate(doc)
