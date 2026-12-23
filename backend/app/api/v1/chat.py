"""Workspace-scoped conversation CRUD and grounded RAG query endpoints."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import get_current_user_id
from app.db.models import Conversation, MediaArtifact, Message, Workspace
from app.db.session import get_db
from app.schemas.chat import (
    ChatModelOptionOut,
    CitationOut,
    ConversationCreate,
    ConversationOut,
    ConversationUpdateIn,
    MessageFeedbackIn,
    MessageOut,
    QueryRequestIn,
    QueryResponseOut,
    WebCitationOut,
)
from app.services.audio_service import audio_unavailable_reason, build_audio_overview_payload
from app.services.chat_modes import (
    allowed_chat_models,
    chunk_text_for_sse,
    normalize_chat_settings,
    resolve_chat_model,
)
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
    web_citations = [WebCitationOut(**wc) for wc in (msg.web_citations_json or [])]
    audio_payload = build_audio_overview_payload(audio_artifact, cached=True) if audio_artifact else None
    mode = msg.chat_mode if msg.chat_mode in ("sources", "web", "hybrid", "general") else "sources"
    return MessageOut(
        id=msg.id,
        conversation_id=msg.conversation_id,
        role="assistant" if msg.role == "assistant" else "user",
        input_mode="voice" if msg.input_mode == "voice" else "text",
        chat_mode=mode,  # type: ignore[arg-type]
        grounding_status=msg.grounding_status,  # type: ignore[arg-type]
        content=msg.content,
        citations=citations,
        web_citations=web_citations,
        search_queries=list(msg.search_queries_json or []),
        mentioned_doc_ids=list(msg.mentioned_doc_ids_json or []),
        model_name=msg.model_name,
        insufficient_evidence=bool(msg.insufficient_evidence),
        cached=bool(msg.cached),
        helpful="up" if msg.helpful == "up" else ("down" if msg.helpful == "down" else None),
        audio_overview=audio_payload,
        created_at=msg.created_at,
    )


@router.get("/models", response_model=list[ChatModelOptionOut])
def list_chat_models(
    wid: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[ChatModelOptionOut]:
    require_owned_workspace(wid, user_id, db)
    return [ChatModelOptionOut(**m) for m in allowed_chat_models(settings)]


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
    settings: Settings = Depends(get_settings),
) -> ConversationOut:
    require_unlocked(require_owned_workspace(wid, user_id, db))
    title = ((payload.title if payload else None) or "").strip() or "New Study Conversation"
    mode = (payload.chat_mode if payload and payload.chat_mode else "hybrid")
    model = resolve_chat_model(payload.model_name if payload else None, settings) if (payload and payload.model_name) else None
    conv = Conversation(
        workspace_id=wid,
        user_id=user_id,
        title=title,
        chat_mode=mode,
        model_name=model,
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return ConversationOut.model_validate(conv)


@router.patch("/{cid}", response_model=ConversationOut)
def update_conversation(
    wid: uuid.UUID,
    cid: uuid.UUID,
    payload: ConversationUpdateIn,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> ConversationOut:
    conv = _require_workspace_conversation(wid, cid, user_id, db, writing=True)
    if payload.title is not None:
        cleaned = payload.title.strip()
        if not cleaned:
            raise AppError("VALIDATION_ERROR", "Title cannot be empty.", 422)
        conv.title = cleaned
    if payload.chat_mode is not None:
        conv.chat_mode = payload.chat_mode
    if payload.model_name is not None:
        conv.model_name = resolve_chat_model(payload.model_name, settings) if payload.model_name.strip() else None
    if payload.chat_settings_json is not None:
        conv.chat_settings_json = normalize_chat_settings(payload.chat_settings_json.model_dump())
    conv.updated_at = datetime.now(timezone.utc)
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return ConversationOut.model_validate(conv)


@router.patch("/{cid}/messages/{mid}/feedback", response_model=MessageOut)
def set_message_feedback(
    wid: uuid.UUID,
    cid: uuid.UUID,
    mid: uuid.UUID,
    payload: MessageFeedbackIn,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> MessageOut:
    conv = _require_workspace_conversation(wid, cid, user_id, db, writing=True)
    msg = db.scalar(
        select(Message).where(Message.id == mid, Message.conversation_id == conv.id)
    )
    if msg is None:
        raise AppError("MESSAGE_NOT_FOUND", "Message not found in this conversation.", 404)
    msg.helpful = payload.helpful
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return _message_to_out(msg)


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
    effective_mode = payload.chat_mode or "sources"
    effective_model = payload.model_name or (conv.model_name if payload.chat_mode is not None else None)
    effective_settings = (
        payload.chat_settings.model_dump()
        if payload.chat_settings is not None
        else (conv.chat_settings_json if payload.chat_mode is not None and conv.chat_settings_json else None)
    )
    rag_res = rag_service.answer_query_with_mode(
        db=db,
        user_id=user_id,
        workspace_id=wid,
        question=cleaned_question,
        chat_mode=effective_mode,
        model_name=effective_model,
        chat_settings=effective_settings,
        mentioned_document_ids=payload.mentioned_document_ids,
        source_ranges=payload.source_ranges,
        quiz_context=payload.quiz_context,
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

    if payload.chat_mode is not None:
        conv.chat_mode = payload.chat_mode

    now_user = datetime.now(timezone.utc)
    raw_asst = datetime.now(timezone.utc)
    now_asst = raw_asst if raw_asst > now_user else (now_user + timedelta(microseconds=1))
    user_msg = Message(
        id=uuid.uuid4(),
        conversation_id=conv.id,
        role="user",
        input_mode=payload.input_mode,
        chat_mode=rag_res.chat_mode,
        mentioned_doc_ids_json=rag_res.mentioned_doc_ids,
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
        chat_mode=rag_res.chat_mode,
        grounding_status=rag_res.grounding_status,
        content=rag_res.answer,
        query_cache_key=rag_res.query_cache_key,
        citations_json=rag_res.citations,
        web_citations_json=rag_res.web_citations,
        search_queries_json=rag_res.search_queries,
        mentioned_doc_ids_json=rag_res.mentioned_doc_ids,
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


def _sse_event(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, default=str)}\n\n"


@router.post("/{cid}/query/stream")
def stream_query_conversation(
    wid: uuid.UUID,
    cid: uuid.UUID,
    payload: QueryRequestIn,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    rag_service: RagService = Depends(get_rag_service),
) -> StreamingResponse:
    """Stream validated chat responses as SSE. Incomplete/aborted turns are not persisted."""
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
        return [{"role": m.role, "content": m.content} for m in reversed(recent_desc)]

    selected_ctx = payload.selected_context.model_dump() if payload.selected_context else None
    effective_mode = payload.chat_mode or (conv.chat_mode if conv.chat_mode in ("sources", "web", "hybrid", "general") else "sources")
    effective_model = payload.model_name or conv.model_name
    effective_settings = (
        payload.chat_settings.model_dump()
        if payload.chat_settings is not None
        else (conv.chat_settings_json if conv.chat_settings_json else None)
    )

    def _event_gen():
        user_msg_id = uuid.uuid4()
        try:
            rag_res = rag_service.answer_query_with_mode(
                db=db,
                user_id=user_id,
                workspace_id=wid,
                question=cleaned_question,
                chat_mode=effective_mode,  # type: ignore[arg-type]
                model_name=effective_model,
                chat_settings=effective_settings,
                mentioned_document_ids=payload.mentioned_document_ids,
                source_ranges=payload.source_ranges,
                quiz_context=payload.quiz_context,
                history_loader=_load_history,
                selected_context=selected_ctx,
                endpoint=f"/workspaces/{wid}/conversations/{cid}/query/stream",
            )
        except AppError as exc:
            yield _sse_event("error", {"code": exc.code, "message": exc.message, "details": exc.details})
            return

        yield _sse_event(
            "meta",
            {
                "conversation_id": str(conv.id),
                "user_message_id": str(user_msg_id),
                "chat_mode": rag_res.chat_mode,
                "model_name": rag_res.model_name,
                "cached": rag_res.cached,
            },
        )
        for delta in chunk_text_for_sse(rag_res.answer):
            yield _sse_event("token", {"delta": delta})

        yield _sse_event(
            "citations",
            {
                "citations": rag_res.citations,
                "web_citations": rag_res.web_citations,
                "search_queries": rag_res.search_queries,
                "grounding_status": rag_res.grounding_status,
            },
        )

        # Persist only once the full validated response has been emitted.
        if conv.title == "New Study Conversation":
            has_prior = (
                db.scalar(select(Message.id).where(Message.conversation_id == conv.id).limit(1)) is not None
            )
            if not has_prior:
                conv.title = cleaned_question[:44]
        if payload.chat_mode is not None:
            conv.chat_mode = payload.chat_mode

        now_user = datetime.now(timezone.utc)
        raw_asst = datetime.now(timezone.utc)
        now_asst = raw_asst if raw_asst > now_user else (now_user + timedelta(microseconds=1))
        user_msg = Message(
            id=user_msg_id,
            conversation_id=conv.id,
            role="user",
            input_mode=payload.input_mode,
            chat_mode=rag_res.chat_mode,
            mentioned_doc_ids_json=rag_res.mentioned_doc_ids,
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
            chat_mode=rag_res.chat_mode,
            grounding_status=rag_res.grounding_status,
            content=rag_res.answer,
            query_cache_key=rag_res.query_cache_key,
            citations_json=rag_res.citations,
            web_citations_json=rag_res.web_citations,
            search_queries_json=rag_res.search_queries,
            mentioned_doc_ids_json=rag_res.mentioned_doc_ids,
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

        yield _sse_event(
            "done",
            {
                "user_message": _message_to_out(user_msg).model_dump(mode="json"),
                "assistant_message": _message_to_out(assistant_msg).model_dump(mode="json"),
                "cached": rag_res.cached,
            },
        )

    return StreamingResponse(
        _event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
