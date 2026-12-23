"""C-10 global owner-isolated search across workspaces, sources, segments, notes, cards, quizzes, and messages."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import get_current_user_id
from app.db.models import (
    Conversation,
    Document,
    DocumentPage,
    Flashcard,
    Message,
    Quiz,
    SourceSegment,
    StudyNote,
    Workspace,
)
from app.db.session import get_db

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
def global_search(
    q: str = Query(..., min_length=1, max_length=200),
    kind: str | None = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    user_id=Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> dict:
    needle = f"%{q.strip()}%"
    owned_ws = list(db.scalars(select(Workspace).where(Workspace.user_id == user_id)).all())
    ws_ids = [w.id for w in owned_ws]
    if not ws_ids:
        return {"query": q.strip(), "results": []}

    results: list[dict] = []
    want = {kind.lower()} if kind else {
        "workspace", "document", "page", "segment", "note", "flashcard", "quiz", "message",
    }

    if "workspace" in want:
        for w in owned_ws:
            if q.strip().lower() in (w.name or "").lower():
                results.append({"kind": "workspace", "id": str(w.id), "workspace_id": str(w.id), "title": w.name, "snippet": w.subject_code or ""})

    if "document" in want:
        for d in db.scalars(select(Document).where(Document.workspace_id.in_(ws_ids), (Document.original_filename.ilike(needle)) | (Document.display_name.ilike(needle))).limit(limit)):
            results.append({"kind": "document", "id": str(d.id), "workspace_id": str(d.workspace_id), "title": d.display_name or d.original_filename, "snippet": d.source_type})

    if "page" in want:
        docs_by_id = {d.id: d for d in db.scalars(select(Document).where(Document.workspace_id.in_(ws_ids))).all()}
        if docs_by_id:
            for p in db.scalars(select(DocumentPage).where(DocumentPage.document_id.in_(list(docs_by_id.keys())), DocumentPage.cleaned_text.ilike(needle)).limit(limit)):
                d = docs_by_id[p.document_id]
                results.append({"kind": "page", "id": str(p.id), "workspace_id": str(d.workspace_id), "document_id": str(d.id), "page_number": p.page_number, "title": f"{d.display_name or d.original_filename} · p.{p.page_number}", "snippet": p.cleaned_text[:180]})

    if "segment" in want:
        for s in db.scalars(select(SourceSegment).where(SourceSegment.workspace_id.in_(ws_ids), SourceSegment.text.ilike(needle)).limit(limit)):
            results.append({"kind": "segment", "id": str(s.id), "workspace_id": str(s.workspace_id), "document_id": str(s.document_id), "start_sec": s.start_sec, "title": s.title or f"{int(s.start_sec)}s", "snippet": s.text[:180]})

    if "note" in want:
        for n in db.scalars(select(StudyNote).where(StudyNote.workspace_id.in_(ws_ids), (StudyNote.title.ilike(needle)) | (StudyNote.markdown_mirror.ilike(needle))).limit(limit)):
            results.append({"kind": "note", "id": str(n.id), "workspace_id": str(n.workspace_id), "title": n.title, "snippet": n.markdown_mirror[:180]})

    if "flashcard" in want:
        for f in db.scalars(select(Flashcard).where(Flashcard.workspace_id.in_(ws_ids), (Flashcard.front.ilike(needle)) | (Flashcard.back.ilike(needle))).limit(limit)):
            results.append({"kind": "flashcard", "id": str(f.id), "workspace_id": str(f.workspace_id), "deck_id": str(f.deck_id), "title": f.front[:100], "snippet": f.back[:180]})

    if "quiz" in want:
        for qz in db.scalars(select(Quiz).where(Quiz.workspace_id.in_(ws_ids), Quiz.title.ilike(needle)).limit(limit)):
            results.append({"kind": "quiz", "id": str(qz.id), "workspace_id": str(qz.workspace_id), "title": qz.title, "snippet": qz.difficulty})

    if "message" in want:
        conv_map = {c.id: c.workspace_id for c in db.scalars(select(Conversation).where(Conversation.workspace_id.in_(ws_ids))).all()}
        if conv_map:
            for m in db.scalars(select(Message).where(Message.conversation_id.in_(list(conv_map.keys())), Message.content.ilike(needle)).limit(limit)):
                results.append({"kind": "message", "id": str(m.id), "workspace_id": str(conv_map[m.conversation_id]), "conversation_id": str(m.conversation_id), "title": m.role, "snippet": m.content[:180]})

    return {"query": q.strip(), "results": results[:limit]}
