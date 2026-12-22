"""Workspace-scoped conversation CRUD and grounded RAG query endpoints."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import get_current_user_id
from app.db.models import Conversation, MediaArtifact, Message, Workspace
from app.db.session import get_db
from app.schemas.chat import (
    CitationOut,
    ConversationCreate,
    ConversationOut,
    MessageOut,
    QueryRequestIn,
    QueryResponseOut,
)
from app.services.audio_service import audio_unavailable_reason, build_audio_overview_payload
from app.services.embedding_service import EmbeddingService, get_embedding_service
from app.services.rag_service import RagService
from app.services.vector_service import VectorService, get_vector_service
from app.services.workspace_tree import require_ai_enabled, require_owned_workspace, require_unlocked

router = APIRouter(prefix="/workspaces/{wid}/conversations", tags=["chat"])


def get_rag_service(
    settings: Settings = Depends(get_settings),
    embedding_service: EmbeddingService = Depends(get_embedding_service),
    vector_service: VectorService = Depends(get_vector_service),
) -> RagService:
    return RagService(
        settings=settings,
        embedding_service=embedding_service,
        vector_service=vector_service,
    )


def _require_workspace_conversation(
    wid: uuid.UUID,
    cid: uuid.UUID,
    user_id: uuid.UUID,
    db: Session,
    *,
    writing: bool = False,
    generating: bool = False,
) -> Conversation:
    row = db.execute(
        select(Workspace, Conversation)
        .outerjoin(
            Conversation,
            (Conversation.id == cid) & (Conversation.workspace_id == Workspace.id),
        )
        .where(Workspace.id == wid)
    ).first()
    if row is None or row[0].user_id != user_id:
        raise AppError(
            code="WORKSPACE_FORBIDDEN",
            message="Workspace not found or access denied.",
            status_code=403,
        )
    if row[1] is None:
        raise AppError(
            code="CONVERSATION_NOT_FOUND",
            message="Conversation not found in this workspace.",
            status_code=404,
        )
    if writing or generating:
        require_unlocked(row[0])
    if generating:
        require_ai_enabled(row[0])
    return row[1]


def _message_to_out(
    msg: Message,
    audio_artifact: MediaArtifact | None = None,
) -> MessageOut:
    citations = [CitationOut(**c) for c in (msg.citations_json or [])]
    audio_payload = build_audio_overview_payload(audio_artifact, cached=True) if audio_artifact else None
    return MessageOut(
        id=msg.id,
        conversation_id=msg.conversation_id,
        role="assistant" if msg.role == "assistant" else "user",
        input_mode="voice" if msg.input_mode == "voice" else "text",
        content=msg.content,
        citations=citations,
        insufficient_evidence=bool(msg.insufficient_evidence),
        cached=bool(msg.cached),
        helpful="up" if msg.helpful == "up" else ("down" if msg.helpful == "down" else None),
        audio_overview=audio_payload,
        created_at=msg.created_at,
    )


@router.get("", response_model=list[ConversationOut])
def list_conversations(
    wid: uuid.UUID,
    q: str | None = Query(default=None),
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> list[ConversationOut]:
    require_owned_workspace(wid, user_id, db)
    stmt = select(Conversation).where(Conversation.workspace_id == wid)
    if q and q.strip():
        stmt = stmt.where(Conversation.title.ilike(f"%{q.strip()}%"))
    rows = db.scalars(stmt.order_by(Conversation.updated_at.desc())).all()
    return [ConversationOut.model_validate(c) for c in rows]


@router.post("", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
def create_conversation(
    wid: uuid.UUID,
    payload: ConversationCreate | None = None,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> ConversationOut:
    require_unlocked(require_owned_workspace(wid, user_id, db))
    title = ((payload.title if payload else None) or "").strip() or "New Study Conversation"
    conv = Conversation(
        workspace_id=wid,
        user_id=user_id,
        title=title,
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return ConversationOut.model_validate(conv)


@router.delete("/{cid}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    wid: uuid.UUID,
    cid: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> None:
    conv = _require_workspace_conversation(wid, cid, user_id, db, writing=True)
    db.delete(conv)
    db.commit()
    return None


@router.get("/{cid}/messages", response_model=list[MessageOut])
def list_conversation_messages(
    wid: uuid.UUID,
    cid: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> list[MessageOut]:
    conv = _require_workspace_conversation(wid, cid, user_id, db)
    msgs = db.scalars(
        select(Message)
        .where(Message.conversation_id == conv.id)
        .order_by(Message.created_at.asc(), Message.role.desc())
    ).all()
    if not msgs:
        return []
    msg_ids = [m.id for m in msgs]
    audios = db.scalars(
        select(MediaArtifact).where(
            MediaArtifact.workspace_id == wid,
            MediaArtifact.artifact_type == "audio_overview",
            MediaArtifact.message_id.in_(msg_ids),
            MediaArtifact.status != "failed",
        ).order_by(MediaArtifact.created_at.desc(), MediaArtifact.id.desc())
    ).all()
    audio_by_msg: dict[uuid.UUID, MediaArtifact] = {}
    for audio in audios:
        if audio.message_id and audio.message_id not in audio_by_msg:
            if audio.script_text and not audio_unavailable_reason(audio):
                audio_by_msg[audio.message_id] = audio
    return [_message_to_out(m, audio_by_msg.get(m.id)) for m in msgs]


@router.post("/{cid}/query", response_model=QueryResponseOut)
def query_conversation(
    wid: uuid.UUID,
    cid: uuid.UUID,
    payload: QueryRequestIn,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    rag_service: RagService = Depends(get_rag_service),
) -> QueryResponseOut:
    conv = _require_workspace_conversation(wid, cid, user_id, db, generating=True)
    cleaned_question = payload.question.strip()
    if not cleaned_question:
        raise AppError(
            code="VALIDATION_ERROR",
            message="Question text cannot be empty.",
            status_code=422,
        )

    def _load_history() -> list[dict[str, str]]:
        recent_desc = db.scalars(
            select(Message)
            .where(Message.conversation_id == conv.id)
            .order_by(Message.created_at.desc(), Message.role.asc())
            .limit(4)
        ).all()
        return [
            {"role": m.role, "content": m.content}
            for m in reversed(recent_desc)
        ]

    selected_ctx = payload.selected_context.model_dump() if payload.selected_context else None
    rag_res = rag_service.answer_query(
        db=db,
        user_id=user_id,
        workspace_id=wid,
        question=cleaned_question,
        history_loader=_load_history,
        selected_context=selected_ctx,
        endpoint=f"/workspaces/{wid}/conversations/{cid}/query",
    )

    if conv.title == "New Study Conversation":
        has_prior = (
            db.scalar(
                select(Message.id).where(Message.conversation_id == conv.id).limit(1)
            )
            is not None
        )
        if not has_prior:
            conv.title = cleaned_question[:44]

    now_user = datetime.now(timezone.utc)
    raw_asst = datetime.now(timezone.utc)
    now_asst = raw_asst if raw_asst > now_user else (now_user + timedelta(microseconds=1))
    user_msg = Message(
        id=uuid.uuid4(),
        conversation_id=conv.id,
        role="user",
        input_mode=payload.input_mode,
        content=cleaned_question,
        citations_json=[],
        insufficient_evidence=False,
        cached=False,
        created_at=now_user,
    )
    assistant_msg = Message(
        id=uuid.uuid4(),
        conversation_id=conv.id,
        role="assistant",
        input_mode="text",
        content=rag_res.answer,
        query_cache_key=rag_res.query_cache_key,
        citations_json=rag_res.citations,
        insufficient_evidence=rag_res.insufficient_evidence,
        cached=rag_res.cached,
        model_name=rag_res.model_name,
        prompt_tokens=rag_res.prompt_tokens,
        completion_tokens=rag_res.completion_tokens,
        created_at=now_asst,
    )
    db.add_all([user_msg, assistant_msg])
    conv.updated_at = now_asst
    db.add(conv)
    db.commit()

    return QueryResponseOut(
        user_message=_message_to_out(user_msg),
        assistant_message=_message_to_out(assistant_msg),
        cached=rag_res.cached,
    )
