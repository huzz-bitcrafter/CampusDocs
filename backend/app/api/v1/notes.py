"""Persistent study notes, summaries, Markdown export, and index-as-source routes (C-06)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import PlainTextResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import get_current_user_id
from app.db.models import StudyNote
from app.db.session import get_db
from app.schemas.note import (
    NoteIndexToggleIn,
    NoteKind,
    StudyNoteCreate,
    StudyNoteOut,
    StudyNoteUpdate,
    SummaryGenerateIn,
)
from app.services.embedding_service import EmbeddingService, get_embedding_service
from app.services.notes_service import (
    blocks_to_markdown,
    generate_summary_note,
    markdown_to_blocks,
    toggle_note_indexed,
)
from app.services.vector_service import VectorService, get_vector_service
from app.services.workspace_tree import require_ai_enabled, require_owned_workspace, require_unlocked

router = APIRouter(prefix="/workspaces/{wid}", tags=["notes"])


def _get_note(db: Session, wid: uuid.UUID, nid: uuid.UUID) -> StudyNote:
    note = db.scalar(select(StudyNote).where(StudyNote.id == nid, StudyNote.workspace_id == wid))
    if note is None:
        raise AppError("NOTE_NOT_FOUND", "Note not found in this workspace.", 404)
    return note


@router.get("/notes", response_model=list[StudyNoteOut])
def list_notes(
    wid: uuid.UUID,
    kind: NoteKind | None = Query(default=None),
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> list[StudyNoteOut]:
    require_owned_workspace(wid, user_id, db)
    stmt = select(StudyNote).where(StudyNote.workspace_id == wid)
    if kind:
        stmt = stmt.where(StudyNote.note_kind == kind)
    rows = db.scalars(stmt.order_by(StudyNote.updated_at.desc())).all()
    return [StudyNoteOut.model_validate(r) for r in rows]


@router.post("/notes", response_model=StudyNoteOut, status_code=status.HTTP_201_CREATED)
def create_note(
    wid: uuid.UUID,
    payload: StudyNoteCreate,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> StudyNoteOut:
    require_unlocked(require_owned_workspace(wid, user_id, db))
    blocks = list(payload.blocks_json)
    md = payload.markdown
    if not blocks and md:
        blocks = markdown_to_blocks(md)
    mirror = (md if md is not None else blocks_to_markdown(blocks)).strip()
    now = datetime.now(timezone.utc)
    note = StudyNote(
        id=uuid.uuid4(),
        workspace_id=wid,
        note_kind=payload.note_kind,
        title=payload.title.strip(),
        blocks_json=blocks,
        markdown_mirror=mirror,
        citations_json=list(payload.citations_json),
        version_group_id=uuid.uuid4(),
        version_number=1,
        status="ready",
        created_at=now,
        updated_at=now,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return StudyNoteOut.model_validate(note)


@router.get("/notes/{nid}", response_model=StudyNoteOut)
def get_note(
    wid: uuid.UUID,
    nid: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> StudyNoteOut:
    require_owned_workspace(wid, user_id, db)
    return StudyNoteOut.model_validate(_get_note(db, wid, nid))


@router.patch("/notes/{nid}", response_model=StudyNoteOut)
def update_note(
    wid: uuid.UUID,
    nid: uuid.UUID,
    payload: StudyNoteUpdate,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> StudyNoteOut:
    require_unlocked(require_owned_workspace(wid, user_id, db))
    note = _get_note(db, wid, nid)
    if payload.title is not None:
        cleaned = payload.title.strip()
        if not cleaned:
            raise AppError("VALIDATION_ERROR", "Title cannot be empty.", 422)
        note.title = cleaned
    if payload.blocks_json is not None:
        note.blocks_json = list(payload.blocks_json)
        note.markdown_mirror = blocks_to_markdown(note.blocks_json)
    elif payload.markdown is not None:
        note.markdown_mirror = payload.markdown.strip()
        note.blocks_json = markdown_to_blocks(note.markdown_mirror)
    note.updated_at = datetime.now(timezone.utc)
    db.add(note)
    db.commit()
    db.refresh(note)
    return StudyNoteOut.model_validate(note)


@router.delete("/notes/{nid}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(
    wid: uuid.UUID,
    nid: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    vector_service: VectorService = Depends(get_vector_service),
) -> None:
    require_unlocked(require_owned_workspace(wid, user_id, db))
    note = _get_note(db, wid, nid)
    if note.indexed_document_id:
        toggle_note_indexed(db, note, enabled=False, settings=settings, vector_service=vector_service)
    db.delete(note)
    db.commit()
    return None


@router.get("/notes/{nid}/export/markdown", response_class=PlainTextResponse)
def export_note_markdown(
    wid: uuid.UUID,
    nid: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> PlainTextResponse:
    require_owned_workspace(wid, user_id, db)
    note = _get_note(db, wid, nid)
    body = f"# {note.title}\n\n{note.markdown_mirror or blocks_to_markdown(note.blocks_json)}".strip() + "\n"
    safe_name = "".join(c if c.isalnum() or c in "-_ " else "_" for c in note.title).strip() or "note"
    return PlainTextResponse(
        content=body,
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.md"'},
    )


@router.post("/notes/{nid}/index-as-source", response_model=StudyNoteOut)
def index_note_as_source(
    wid: uuid.UUID,
    nid: uuid.UUID,
    payload: NoteIndexToggleIn,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    vector_service: VectorService = Depends(get_vector_service),
) -> StudyNoteOut:
    require_unlocked(require_owned_workspace(wid, user_id, db))
    note = _get_note(db, wid, nid)
    updated = toggle_note_indexed(
        db,
        note,
        enabled=payload.enabled,
        settings=settings,
        vector_service=vector_service,
    )
    return StudyNoteOut.model_validate(updated)


@router.post("/summaries/generate", response_model=StudyNoteOut, status_code=status.HTTP_201_CREATED)
def generate_summary(
    wid: uuid.UUID,
    payload: SummaryGenerateIn,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    embedding_service: EmbeddingService = Depends(get_embedding_service),
    vector_service: VectorService = Depends(get_vector_service),
) -> StudyNoteOut:
    ws = require_owned_workspace(wid, user_id, db)
    require_unlocked(ws)
    require_ai_enabled(ws)
    note = generate_summary_note(
        db,
        user_id=user_id,
        workspace_id=wid,
        settings=settings,
        embedding_service=embedding_service,
        vector_service=vector_service,
        title=payload.title,
        length_preset=payload.length_preset,
        custom_words=payload.custom_words,
        focus=payload.focus,
        source_ranges=payload.source_ranges,
        version_group_id=payload.version_group_id,
    )
    return StudyNoteOut.model_validate(note)
