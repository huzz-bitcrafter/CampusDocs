"""Workspace-scoped Phase 5 Audio Overview and Media endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, BackgroundTasks, Depends
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import get_current_user_id
from app.db.session import get_db
from app.schemas.chat import AudioOverviewPayloadOut
from app.services.audio_service import (
    PiperTtsService,
    build_audio_overview_payload,
    prepare_audio_overview_artifact,
    process_audio_overview_synthesis,
)
from app.services.llm_service import GeminiClient

router = APIRouter(prefix="/workspaces/{wid}", tags=["media"])


def get_audio_llm_client(settings: Settings = Depends(get_settings)) -> GeminiClient:
    return GeminiClient(settings=settings)


def get_piper_tts_service(settings: Settings = Depends(get_settings)) -> PiperTtsService:
    return PiperTtsService(settings=settings)


@router.post(
    "/messages/{mid}/audio-overview",
    response_model=AudioOverviewPayloadOut,
)
def create_message_audio_overview(
    wid: uuid.UUID,
    mid: uuid.UUID,
    background_tasks: BackgroundTasks,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    llm_client: GeminiClient = Depends(get_audio_llm_client),
    tts_service: PiperTtsService = Depends(get_piper_tts_service),
) -> AudioOverviewPayloadOut:
    artifact, cached = prepare_audio_overview_artifact(
        db,
        user_id=user_id,
        workspace_id=wid,
        message_id=mid,
        llm_client=llm_client,
    )
    if not cached:
        background_tasks.add_task(
            process_audio_overview_synthesis,
            artifact.id,
            settings,
            tts_service=tts_service,
        )
    return build_audio_overview_payload(artifact, cached=cached)
