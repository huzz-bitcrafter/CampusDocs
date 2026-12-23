"""C-14 channels, role-controlled locking, messages, and WebRTC huddle readiness."""

from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import get_current_user_id
from app.db.models import Channel, ChannelMember, ChannelMessage, HuddleSession
from app.db.session import get_db
from app.services.workspace_tree import require_owned_workspace

router = APIRouter(tags=["collaboration"])


class ChannelCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    description: str = Field(default="", max_length=500)


class ChannelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    owner_id: uuid.UUID
    name: str
    description: str
    is_locked: bool
    created_at: datetime


class ChannelMessageIn(BaseModel):
    content: str = Field(..., min_length=1, max_length=4000)


class ChannelMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    channel_id: uuid.UUID
    user_id: uuid.UUID
    content: str
    created_at: datetime


def _require_member(db: Session, cid: uuid.UUID, user_id: uuid.UUID) -> Channel:
    ch = db.get(Channel, cid)
    if ch is None:
        raise AppError("CHANNEL_NOT_FOUND", "Channel not found.", 404)
    member = db.scalar(select(ChannelMember).where(ChannelMember.channel_id == cid, ChannelMember.user_id == user_id))
    if member is None:
        raise AppError("CHANNEL_FORBIDDEN", "Join this channel first.", 403)
    return ch


@router.get("/channels", response_model=list[ChannelOut])
def list_channels(user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    member_ids = list(db.scalars(select(ChannelMember.channel_id).where(ChannelMember.user_id == user_id)).all())
    if not member_ids:
        return []
    rows = db.scalars(select(Channel).where(Channel.id.in_(member_ids)).order_by(Channel.created_at.asc())).all()
    return [ChannelOut.model_validate(r) for r in rows]


@router.post("/channels", response_model=ChannelOut, status_code=status.HTTP_201_CREATED)
def create_channel(payload: ChannelCreate, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    ch = Channel(id=uuid.uuid4(), owner_id=user_id, name=payload.name.strip().lstrip("#"), description=payload.description.strip(), is_locked=False, created_at=now)
    db.add(ch)
    db.flush()
    db.add(ChannelMember(id=uuid.uuid4(), channel_id=ch.id, user_id=user_id, role="owner", joined_at=now))
    db.commit()
    db.refresh(ch)
    return ChannelOut.model_validate(ch)


@router.patch("/channels/{cid}/lock", response_model=ChannelOut)
def toggle_channel_lock(cid: uuid.UUID, locked: bool, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    ch = db.get(Channel, cid)
    if ch is None or ch.owner_id != user_id:
        raise AppError("CHANNEL_FORBIDDEN", "Only the channel owner can change the lock.", 403)
    ch.is_locked = locked
    db.add(ch)
    db.commit()
    db.refresh(ch)
    return ChannelOut.model_validate(ch)


@router.get("/channels/{cid}/messages", response_model=list[ChannelMessageOut])
def list_channel_messages(cid: uuid.UUID, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    _require_member(db, cid, user_id)
    rows = db.scalars(select(ChannelMessage).where(ChannelMessage.channel_id == cid).order_by(ChannelMessage.created_at.asc())).all()
    return [ChannelMessageOut.model_validate(r) for r in rows]


@router.post("/channels/{cid}/messages", response_model=ChannelMessageOut, status_code=status.HTTP_201_CREATED)
def post_channel_message(cid: uuid.UUID, payload: ChannelMessageIn, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    ch = _require_member(db, cid, user_id)
    if ch.is_locked and ch.owner_id != user_id:
        raise AppError("CHANNEL_LOCKED", "This channel is locked.", 423)
    msg = ChannelMessage(id=uuid.uuid4(), channel_id=cid, user_id=user_id, content=payload.content.strip(), created_at=datetime.now(timezone.utc))
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return ChannelMessageOut.model_validate(msg)


@router.get("/workspaces/{wid}/huddle")
def get_huddle_status(wid: uuid.UUID, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)) -> dict:
    require_owned_workspace(wid, user_id, db)
    stun_url = os.getenv("WEBRTC_STUN_URL", "").strip()
    turn_url = os.getenv("WEBRTC_TURN_URL", "").strip()
    session = db.scalar(select(HuddleSession).where(HuddleSession.workspace_id == wid, HuddleSession.is_active.is_(True)))
    configured = bool(stun_url or turn_url)
    return {
        "workspace_id": str(wid),
        "webrtc_configured": configured,
        "message": (
            "WebRTC signaling ready."
            if configured
            else "STUN/TURN servers are not configured in this environment. Set WEBRTC_STUN_URL / WEBRTC_TURN_URL to enable remote huddles."
        ),
        "active_session_id": str(session.id) if session else None,
    }
