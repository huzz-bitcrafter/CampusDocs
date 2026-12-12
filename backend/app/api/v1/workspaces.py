"""Workspace CRUD, cover upload, and authenticated media endpoints (Phase 2 scaffold)."""

from __future__ import annotations

import shutil
import uuid

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import get_current_user_id
from app.db.models import Document, MediaArtifact, Workspace
from app.db.session import get_db
from app.schemas.workspace import (
    CoverUploadResponse,
    MediaArtifactOut,
    WorkspaceCreate,
    WorkspaceOut,
    WorkspaceUpdate,
)
from app.services.storage_service import StorageService
from app.services.vector_service import VectorService

router = APIRouter(prefix="/workspaces", tags=["workspaces"])


def require_owned_workspace(
    wid: uuid.UUID,
    user_id: uuid.UUID,
    db: Session,
) -> Workspace:
    ws = db.get(Workspace, wid)
    if ws is None or ws.user_id != user_id:
        raise AppError(
            code="WORKSPACE_FORBIDDEN",
            message="Workspace not found or access denied.",
            status_code=403,
        )
    return ws


def _workspace_to_out(ws: Workspace, doc_count: int) -> WorkspaceOut:
    return WorkspaceOut(
        id=ws.id,
        user_id=ws.user_id,
        name=ws.name,
        subject_code=ws.subject_code,
        description=ws.description,
        doc_count=doc_count,
        max_docs=ws.max_docs,
        cover_image_url=ws.cover_image_url,
        use_custom_summary=ws.use_custom_summary,
        custom_summary=ws.custom_summary,
        created_at=ws.created_at,
        updated_at=ws.updated_at,
    )


@router.get("", response_model=list[WorkspaceOut])
def list_workspaces(
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> list[WorkspaceOut]:
    rows = db.scalars(
        select(Workspace)
        .where(Workspace.user_id == user_id)
        .order_by(Workspace.updated_at.desc())
    ).all()
    if not rows:
        return []
    ws_ids = [w.id for w in rows]
    counts_raw = db.execute(
        select(Document.workspace_id, func.count(Document.id))
        .where(Document.workspace_id.in_(ws_ids))
        .group_by(Document.workspace_id)
    ).all()
    count_map = {wid: int(cnt) for wid, cnt in counts_raw}
    return [_workspace_to_out(w, count_map.get(w.id, 0)) for w in rows]


@router.post("", response_model=WorkspaceOut, status_code=status.HTTP_201_CREATED)
def create_workspace(
    payload: WorkspaceCreate,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> WorkspaceOut:
    ws = Workspace(
        user_id=user_id,
        name=payload.name.strip(),
        subject_code=payload.subject_code.strip().upper(),
        description=payload.description.strip(),
    )
    db.add(ws)
    db.commit()
    db.refresh(ws)
    return _workspace_to_out(ws, 0)


@router.patch("/{wid}", response_model=WorkspaceOut)
def update_workspace(
    wid: uuid.UUID,
    payload: WorkspaceUpdate,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> WorkspaceOut:
    ws = require_owned_workspace(wid, user_id, db)
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        if field == "name" and value is not None:
            setattr(ws, field, value.strip())
        elif field == "subject_code" and value is not None:
            setattr(ws, field, value.strip().upper())
        else:
            setattr(ws, field, value)
    db.add(ws)
    db.commit()
    db.refresh(ws)
    doc_count = int(
        db.scalar(select(func.count(Document.id)).where(Document.workspace_id == ws.id)) or 0
    )
    return _workspace_to_out(ws, doc_count)


@router.delete("/{wid}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workspace(
    wid: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> None:
    ws = require_owned_workspace(wid, user_id, db)
    VectorService(settings.chroma_root).delete_workspace_chunks(ws.id)
    for folder in (
        settings.storage_root / "uploads" / str(ws.id),
        settings.storage_root / "media" / str(ws.id),
    ):
        if folder.exists():
            shutil.rmtree(folder, ignore_errors=True)
    db.delete(ws)
    db.commit()
    return None


@router.post("/{wid}/cover", response_model=CoverUploadResponse)
async def upload_workspace_cover(
    wid: uuid.UUID,
    file: UploadFile = File(...),
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> CoverUploadResponse:
    ws = require_owned_workspace(wid, user_id, db)
    payload = await file.read()
    StorageService(settings).validate_and_store_cover(ws.id, payload)
    cover_url = f"{settings.API_V1_PREFIX}/workspaces/{ws.id}/media?asset=cover"
    ws.cover_image_url = cover_url
    db.add(ws)
    db.commit()
    return CoverUploadResponse(cover_image_url=cover_url)


@router.get("/{wid}/media", response_model=None)
def get_workspace_media(
    wid: uuid.UUID,
    asset: str | None = Query(default=None),
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[MediaArtifactOut] | FileResponse:
    ws = require_owned_workspace(wid, user_id, db)
    if asset == "cover":
        found = StorageService(settings).find_workspace_cover(ws.id)
        if found is None:
            raise AppError(
                code="MEDIA_NOT_FOUND",
                message="No custom cover image found for this workspace.",
                status_code=404,
            )
        cover_path, mime = found
        return FileResponse(path=cover_path, media_type=mime)

    artifacts = db.scalars(
        select(MediaArtifact)
        .where(MediaArtifact.workspace_id == ws.id)
        .order_by(MediaArtifact.created_at.desc())
    ).all()
    return [
        MediaArtifactOut(
            id=a.id,
            workspace_id=a.workspace_id,
            message_id=a.message_id,
            artifact_type=a.artifact_type,
            topic=a.topic,
            status=a.status,
            pipeline_step=a.pipeline_step,
            duration_seconds=a.duration_seconds,
            citations=a.citations_json or [],
            storyboard=a.storyboard_json or [],
            download_url=(
                f"{settings.API_V1_PREFIX}/workspaces/{ws.id}/media/{a.id}/download"
                if a.file_path
                else None
            ),
            error_message=a.error_message,
            created_at=a.created_at,
        )
        for a in artifacts
    ]
