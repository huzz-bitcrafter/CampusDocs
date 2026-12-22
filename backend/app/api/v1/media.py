"""Workspace-scoped Phase 5 Audio Overview, Explainer Video, Polling, and Media Streaming endpoints."""

from __future__ import annotations

import re
import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, Response, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.v1.workspaces import media_artifact_to_out
from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import get_current_user_id, get_current_user_id_stream
from app.db.models import Conversation, MediaArtifact, Message
from app.db.session import get_db
from app.schemas.chat import AudioOverviewPayloadOut, AudioVoiceOut, AudioVoicesOut, WorkspaceAudioIn
from app.schemas.workspace import ExplainerVideoCreateIn, MediaArtifactOut
from app.services.audio_service import (
    PiperTtsService,
    PiperVoice,
    piper_voices,
    select_voice,
    prepare_recording,
    build_audio_overview_payload,
    prepare_audio_overview_artifact,
    process_audio_overview_synthesis,
)
from app.services.workspace_audio import WorkspaceAudioService, get_workspace_audio_service
from app.services.embedding_service import EmbeddingService, get_embedding_service
from app.services.llm_service import GeminiClient
from app.services.vector_service import VectorService, get_active_document_ids, get_vector_service
from app.services.video_service import ExplainerVideoService, process_explainer_video_generation
from app.services.workspace_tree import require_ai_enabled, require_owned_workspace, require_unlocked

router = APIRouter(prefix="/workspaces/{wid}", tags=["media"])


def get_audio_llm_client(settings: Settings = Depends(get_settings)) -> GeminiClient:
    return GeminiClient(settings=settings)


def get_piper_tts_service(settings: Settings = Depends(get_settings)) -> PiperTtsService:
    return PiperTtsService(settings=settings)


def get_explainer_video_service(
    settings: Settings = Depends(get_settings),
    embedding_service: EmbeddingService = Depends(get_embedding_service),
    vector_service: VectorService = Depends(get_vector_service),
) -> ExplainerVideoService:
    return ExplainerVideoService(
        settings=settings,
        embedding_service=embedding_service,
        vector_service=vector_service,
    )


def _require_generation(wid: uuid.UUID, user_id: uuid.UUID, db: Session) -> None:
    workspace = require_owned_workspace(wid, user_id, db)
    require_unlocked(workspace)
    require_ai_enabled(workspace)


def _require_workspace_media(
    wid: uuid.UUID,
    aid: uuid.UUID,
    user_id: uuid.UUID,
    db: Session,
) -> MediaArtifact:
    require_owned_workspace(wid, user_id, db)
    art = db.get(MediaArtifact, aid)
    if art is None or art.workspace_id != wid:
        raise AppError(
            code="MEDIA_NOT_FOUND",
            message="Media artifact not found in this workspace.",
            status_code=404,
        )
    return art


def _safe_download_filename(art: MediaArtifact, ext: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9._-]+", "_", (art.topic or art.artifact_type).strip()).strip("_")
    base = (slug or art.artifact_type)[:60]
    return f"{base}_{str(art.id)[:8]}.{ext.lstrip('.')}"


@router.get("/audio-voices", response_model=AudioVoicesOut)
def list_audio_voices(
    wid: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AudioVoicesOut:
    require_owned_workspace(wid, user_id, db)
    voices = piper_voices(settings)
    return AudioVoicesOut(
        default_voice_id=next(iter(voices), None),
        voices=[AudioVoiceOut(id=v.id, label=v.label) for v in voices.values()],
    )


def _queue_audio(
    artifact: MediaArtifact,
    cached: bool,
    voice: PiperVoice,
    background_tasks: BackgroundTasks,
    settings: Settings,
    tts_service: PiperTtsService,
) -> AudioOverviewPayloadOut:
    if not cached:
        background_tasks.add_task(
            process_audio_overview_synthesis,
            artifact.id,
            settings,
            tts_service=tts_service.with_voice(voice),
        )
    return build_audio_overview_payload(artifact, cached=cached)


@router.post("/audio-overview", response_model=AudioOverviewPayloadOut)
def create_workspace_audio_overview(
    wid: uuid.UUID,
    payload: WorkspaceAudioIn,
    background_tasks: BackgroundTasks,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    service: WorkspaceAudioService = Depends(get_workspace_audio_service),
    tts_service: PiperTtsService = Depends(get_piper_tts_service),
) -> AudioOverviewPayloadOut:
    _require_generation(wid, user_id, db)
    voice = select_voice(settings, payload.voice_id)
    focus = payload.focus.strip()

    def selection() -> str:
        return service.cache_key(db, user_id, wid, focus)

    artifact, cached = prepare_recording(
        db,
        workspace_id=wid,
        message_id=None,
        topic=focus or "Workspace Audio Overview",
        voice=voice,
        source_key=selection(),
        generate=lambda: service.generate(db, user_id, wid, focus),
        check_selection=selection,
    )
    return _queue_audio(artifact, cached, voice, background_tasks, settings, tts_service)


@router.post(
    "/messages/{mid}/audio-overview",
    response_model=AudioOverviewPayloadOut,
)
def create_message_audio_overview(
    wid: uuid.UUID,
    mid: uuid.UUID,
    background_tasks: BackgroundTasks,
    voice_id: str | None = None,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    llm_client: GeminiClient = Depends(get_audio_llm_client),
    tts_service: PiperTtsService = Depends(get_piper_tts_service),
) -> AudioOverviewPayloadOut:
    voice = select_voice(settings, voice_id)
    artifact, cached = prepare_audio_overview_artifact(
        db,
        user_id=user_id,
        workspace_id=wid,
        message_id=mid,
        llm_client=llm_client,
        voice=voice,
    )
    return _queue_audio(artifact, cached, voice, background_tasks, settings, tts_service)


@router.post(
    "/explainer-videos",
    response_model=MediaArtifactOut,
    status_code=status.HTTP_202_ACCEPTED,
)
def create_explainer_video(
    wid: uuid.UUID,
    payload: ExplainerVideoCreateIn,
    background_tasks: BackgroundTasks,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    video_service: ExplainerVideoService = Depends(get_explainer_video_service),
) -> MediaArtifactOut:
    _require_generation(wid, user_id, db)
    get_active_document_ids(db, wid)

    cleaned_topic = payload.topic.strip()
    if not cleaned_topic:
        raise AppError(
            code="VALIDATION_ERROR",
            message="Explainer topic cannot be empty.",
            status_code=422,
        )

    linked_msg_id: uuid.UUID | None = None
    if payload.message_id is not None:
        msg = db.get(Message, payload.message_id)
        if msg is not None:
            conv = db.get(Conversation, msg.conversation_id)
            if conv is not None and conv.workspace_id == wid:
                linked_msg_id = msg.id

    artifact = MediaArtifact(
        id=uuid.uuid4(),
        workspace_id=wid,
        message_id=linked_msg_id,
        artifact_type="explainer_video",
        topic=cleaned_topic[:255],
        script_text=None,
        storyboard_json=[],
        citations_json=[],
        file_path=None,
        duration_seconds=0,
        status="pending",
        pipeline_step="storyboard",
        error_message=None,
    )
    db.add(artifact)
    db.commit()
    db.refresh(artifact)

    background_tasks.add_task(
        process_explainer_video_generation,
        artifact.id,
        user_id,
        settings,
        service=video_service,
    )
    return media_artifact_to_out(artifact, settings)


@router.get("/media/{aid}", response_model=MediaArtifactOut)
def get_media_artifact(
    wid: uuid.UUID,
    aid: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> MediaArtifactOut:
    art = _require_workspace_media(wid, aid, user_id, db)
    return media_artifact_to_out(art, settings)


@router.get("/media/{aid}/download")
def download_media_artifact(
    wid: uuid.UUID,
    aid: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id_stream),
    db: Session = Depends(get_db),
) -> Response:
    art = _require_workspace_media(wid, aid, user_id, db)
    if art.status != "ready" or not art.file_path:
        raise AppError(
            code="MEDIA_NOT_FOUND",
            message="Media artifact is not ready for download.",
            status_code=404,
        )
    art_path = Path(art.file_path)
    if not art_path.is_file():
        raise AppError(
            code="MEDIA_NOT_FOUND",
            message="Stored media file is missing on disk.",
            status_code=404,
        )

    ext = art_path.suffix.lstrip(".").lower() or ("wav" if art.artifact_type == "audio_overview" else "mp4")
    media_type = "audio/wav" if ext == "wav" else "video/mp4"
    filename = _safe_download_filename(art, ext)
    # Let Starlette stream and validate byte ranges, including suffix requests.
    return FileResponse(
        path=art_path,
        media_type=media_type,
        filename=filename,
        headers={"Cache-Control": "private, no-store"},
    )
