"""C-11 calendar events, invites/RSVP, due-soon feed, and unified calendar items."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import get_current_user_id
from app.db.models import CalendarEvent, CalendarEventInvite, FlashcardDeck, Quiz, Workspace
from app.db.session import get_db

router = APIRouter(tags=["calendar"])


class CalendarEventCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: str = Field(default="", max_length=2000)
    workspace_id: uuid.UUID | None = None
    starts_at: datetime
    ends_at: datetime
    all_day: bool = False
    invitee_emails: list[str] = Field(default_factory=list)


class CalendarEventUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    all_day: bool | None = None


class CalendarEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    owner_id: uuid.UUID
    workspace_id: uuid.UUID | None = None
    title: str
    description: str
    starts_at: datetime
    ends_at: datetime
    all_day: bool
    created_at: datetime
    updated_at: datetime


class InviteRsvpIn(BaseModel):
    rsvp_status: str = Field(..., pattern="^(pending|accepted|declined|maybe)$")


@router.get("/calendar/events", response_model=list[CalendarEventOut])
def list_events(user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    rows = db.scalars(select(CalendarEvent).where(CalendarEvent.owner_id == user_id).order_by(CalendarEvent.starts_at.asc())).all()
    return [CalendarEventOut.model_validate(r) for r in rows]


@router.post("/calendar/events", response_model=CalendarEventOut, status_code=status.HTTP_201_CREATED)
def create_event(payload: CalendarEventCreate, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    if payload.ends_at < payload.starts_at:
        raise AppError("VALIDATION_ERROR", "ends_at must be on or after starts_at.", 422)
    now = datetime.now(timezone.utc)
    ev = CalendarEvent(
        id=uuid.uuid4(), owner_id=user_id, workspace_id=payload.workspace_id,
        title=payload.title.strip(), description=payload.description.strip(),
        starts_at=payload.starts_at, ends_at=payload.ends_at, all_day=payload.all_day,
        created_at=now, updated_at=now,
    )
    db.add(ev)
    db.flush()
    for email in payload.invitee_emails:
        clean = email.strip().lower()
        if clean:
            db.add(CalendarEventInvite(id=uuid.uuid4(), event_id=ev.id, invitee_email=clean, rsvp_status="pending", created_at=now))
    db.commit()
    db.refresh(ev)
    return CalendarEventOut.model_validate(ev)


@router.patch("/calendar/events/{eid}", response_model=CalendarEventOut)
def update_event(eid: uuid.UUID, payload: CalendarEventUpdate, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    ev = db.scalar(select(CalendarEvent).where(CalendarEvent.id == eid, CalendarEvent.owner_id == user_id))
    if ev is None:
        raise AppError("EVENT_NOT_FOUND", "Calendar event not found.", 404)
    if payload.title is not None:
        ev.title = payload.title.strip()
    if payload.description is not None:
        ev.description = payload.description.strip()
    if payload.starts_at is not None:
        ev.starts_at = payload.starts_at
    if payload.ends_at is not None:
        ev.ends_at = payload.ends_at
    if payload.all_day is not None:
        ev.all_day = payload.all_day
    if ev.ends_at < ev.starts_at:
        raise AppError("VALIDATION_ERROR", "ends_at must be on or after starts_at.", 422)
    ev.updated_at = datetime.now(timezone.utc)
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return CalendarEventOut.model_validate(ev)


@router.delete("/calendar/events/{eid}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(eid: uuid.UUID, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    ev = db.scalar(select(CalendarEvent).where(CalendarEvent.id == eid, CalendarEvent.owner_id == user_id))
    if ev is None:
        raise AppError("EVENT_NOT_FOUND", "Calendar event not found.", 404)
    db.delete(ev)
    db.commit()
    return None


@router.patch("/calendar/invites/{invite_id}/rsvp")
def rsvp_invite(invite_id: uuid.UUID, payload: InviteRsvpIn, user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    inv = db.get(CalendarEventInvite, invite_id)
    if inv is None:
        raise AppError("INVITE_NOT_FOUND", "Invite not found.", 404)
    inv.rsvp_status = payload.rsvp_status
    db.add(inv)
    db.commit()
    return {"id": str(inv.id), "rsvp_status": inv.rsvp_status}


@router.get("/home/due-soon")
def home_due_soon(days: int = Query(default=14, ge=1, le=90), user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    cutoff = now + timedelta(days=days)
    workspaces = list(db.scalars(select(Workspace).where(Workspace.user_id == user_id)).all())
    ws_ids = [w.id for w in workspaces]
    items: list[dict] = []
    for w in workspaces:
        if w.due_at:
            dt = w.due_at if w.due_at.tzinfo else w.due_at.replace(tzinfo=timezone.utc)
            if now - timedelta(days=1) <= dt <= cutoff:
                items.append({"kind": "page", "id": str(w.id), "workspace_id": str(w.id), "title": w.name, "due_at": dt.isoformat()})
    if ws_ids:
        for d in db.scalars(select(FlashcardDeck).where(FlashcardDeck.workspace_id.in_(ws_ids), FlashcardDeck.due_at.is_not(None))):
            dt = d.due_at if d.due_at.tzinfo else d.due_at.replace(tzinfo=timezone.utc)
            if now - timedelta(days=1) <= dt <= cutoff:
                items.append({"kind": "flashcard_deck", "id": str(d.id), "workspace_id": str(d.workspace_id), "title": d.title, "due_at": dt.isoformat()})
        for q in db.scalars(select(Quiz).where(Quiz.workspace_id.in_(ws_ids), Quiz.due_at.is_not(None))):
            dt = q.due_at if q.due_at.tzinfo else q.due_at.replace(tzinfo=timezone.utc)
            if now - timedelta(days=1) <= dt <= cutoff:
                items.append({"kind": "quiz", "id": str(q.id), "workspace_id": str(q.workspace_id), "title": q.title, "due_at": dt.isoformat()})
    items.sort(key=lambda x: x["due_at"])
    return {"days": days, "items": items}


@router.get("/calendar/items")
def calendar_items(user_id: uuid.UUID = Depends(get_current_user_id), db: Session = Depends(get_db)):
    events = [
        {"kind": "event", "id": str(e.id), "title": e.title, "starts_at": e.starts_at.isoformat(), "ends_at": e.ends_at.isoformat(), "all_day": e.all_day}
        for e in db.scalars(select(CalendarEvent).where(CalendarEvent.owner_id == user_id)).all()
    ]
    due = home_due_soon(days=90, user_id=user_id, db=db)["items"]
    return {"events": events, "due_items": due}
