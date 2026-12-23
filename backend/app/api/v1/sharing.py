"""C-12 share/publish links, public read-only snapshots, notifications, translate, and duplicate."""

from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import get_current_user_id
from app.db.models import Notification, ShareLink, StudyNote, Workspace
from app.db.session import get_db
from app.services.llm_service import GeminiClient
from app.services.workspace_tree import require_owned_workspace, require_unlocked

router = APIRouter(tags=["sharing"])

_TRANSLATION_CACHE: dict[str, str] = {}


class ShareCreateIn(BaseModel):
    permission: str = Field(default="view", pattern="^(view|comment|edit)$")
    expires_at: datetime | None = None


class ShareOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    workspace_id: uuid.UUID
    slug: str
    permission: str
    is_enabled: bool
    expires_at: datetime | None = None
    created_at: datetime


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    kind: str
    title: str
    body: str
    link: str | None = None
    is_read: bool
    created_at: datetime


class TranslateIn(BaseModel):
    text: str = Field(..., min_length=1, max_length=8000)
    target_language: str = Field(..., min_length=2, max_length=40)


@router.get("/workspaces/{wid}/shares", response_model=list[ShareOut])
def list_shares(wid: uuid.UUID, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    require_owned_workspace(wid, user_id, db)
    rows = db.scalars(select(ShareLink).where(ShareLink.workspace_id == wid).order_by(ShareLink.created_at.desc())).all()
    return [ShareOut.model_validate(r) for r in rows]


@router.post("/workspaces/{wid}/shares", response_model=ShareOut, status_code=status.HTTP_201_CREATED)
def create_share(wid: uuid.UUID, payload: ShareCreateIn, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    require_owned_workspace(wid, user_id, db)
    link = ShareLink(
        id=uuid.uuid4(), workspace_id=wid, slug=secrets.token_urlsafe(12),
        permission=payload.permission, is_enabled=True, expires_at=payload.expires_at,
        created_by=user_id, created_at=datetime.now(timezone.utc),
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    return ShareOut.model_validate(link)


@router.delete("/workspaces/{wid}/shares/{sid}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_share(wid: uuid.UUID, sid: uuid.UUID, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    require_owned_workspace(wid, user_id, db)
    link = db.scalar(select(ShareLink).where(ShareLink.id == sid, ShareLink.workspace_id == wid))
    if link is None:
        raise AppError("SHARE_NOT_FOUND", "Share link not found.", 404)
    link.is_enabled = False
    db.add(link)
    db.commit()
    return None


@router.get("/public/p/{slug}")
def public_snapshot(slug: str, db: Session = Depends(get_db)) -> dict:
    """Read-only public page snapshot. Never leaks private messages, stats, or other pages."""
    link = db.scalar(select(ShareLink).where(ShareLink.slug == slug, ShareLink.is_enabled.is_(True)))
    if link is None:
        raise AppError("PUBLIC_PAGE_NOT_FOUND", "Published page not found or revoked.", 404)
    if link.expires_at:
        exp = link.expires_at if link.expires_at.tzinfo else link.expires_at.replace(tzinfo=timezone.utc)
        if exp < datetime.now(timezone.utc):
            raise AppError("PUBLIC_PAGE_NOT_FOUND", "Published page link has expired.", 404)
    ws = db.get(Workspace, link.workspace_id)
    if ws is None:
        raise AppError("PUBLIC_PAGE_NOT_FOUND", "Published page not found.", 404)
    notes = [
        {"title": n.title, "note_kind": n.note_kind, "markdown": n.markdown_mirror}
        for n in db.scalars(select(StudyNote).where(StudyNote.workspace_id == ws.id)).all()
    ]
    return {
        "slug": link.slug,
        "permission": link.permission,
        "title": ws.name,
        "subject_code": ws.subject_code,
        "notes": notes,
    }


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    rows = db.scalars(select(Notification).where(Notification.user_id == user_id).order_by(Notification.created_at.desc()).limit(50)).all()
    return [NotificationOut.model_validate(r) for r in rows]


@router.patch("/notifications/{nid}/read", response_model=NotificationOut)
def mark_notification_read(nid: uuid.UUID, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    notif = db.scalar(select(Notification).where(Notification.id == nid, Notification.user_id == user_id))
    if notif is None:
        raise AppError("NOTIFICATION_NOT_FOUND", "Notification not found.", 404)
    notif.is_read = True
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return NotificationOut.model_validate(notif)


@router.post("/translate")
def translate_text(
    payload: TranslateIn,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    key = hashlib.sha256(f"{payload.target_language.lower()}:{payload.text}".encode("utf-8")).hexdigest()
    if key in _TRANSLATION_CACHE:
        return {"translated_text": _TRANSLATION_CACHE[key], "target_language": payload.target_language, "cached": True}
    ans = GeminiClient(settings).generate_grounded_answer(
        f"Translate the following text into {payload.target_language}. Preserve Markdown formatting. Return only the translation.\n\n{payload.text}",
        system_instruction="You are a precise academic translator. Return only the translated text.",
        db=db,
        user_id=user_id,
        endpoint="/translate",
        max_output_tokens=1500,
    )
    translated = ans.text.strip()
    _TRANSLATION_CACHE[key] = translated
    return {"translated_text": translated, "target_language": payload.target_language, "cached": False}
