"""Import public sources into a private workspace."""

from collections import deque
import re
import threading
import time
from uuid import UUID, uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import get_current_user_id
from app.db.models import Document, SourceSegment
from app.db.session import get_db
from app.schemas.document import DocumentOut, SourceURLIn
from app.services import public_sources
from app.services.ingestion_service import process_document_ingestion
from app.services.storage_service import StorageService
from app.services.workspace_tree import lock_owner, require_owned_workspace, require_unlocked

router = APIRouter(prefix="/workspaces/{wid}/sources", tags=["sources"])

_import_lock = threading.Lock()
_recent_imports: deque[tuple[float, UUID]] = deque()


def _limit_imports(user_id: UUID) -> None:
    # Count attempts, including unreachable URLs. Expire idle users as well.
    with _import_lock:
        now = time.monotonic()
        while _recent_imports and _recent_imports[0][0] <= now - 60:
            _recent_imports.popleft()
        if sum(uid == user_id for _, uid in _recent_imports) >= 10:
            raise AppError("SOURCE_RATE_LIMITED", "Limit of 10 link imports per minute reached.", 429)
        _recent_imports.append((now, user_id))


def _check_capacity(wid: UUID, user_id: UUID, db: Session) -> None:
    ws = require_owned_workspace(wid, user_id, db)
    require_unlocked(ws)
    count = db.scalar(select(func.count(Document.id)).where(Document.workspace_id == wid))
    if count >= ws.max_docs:
        raise AppError("WORKSPACE_LIMIT_REACHED", f"Workspace limit of {ws.max_docs} documents reached.", 400)


@router.post("/url", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
def import_url(
    wid: UUID,
    payload: SourceURLIn,
    background_tasks: BackgroundTasks,
    user_id: UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DocumentOut:
    _check_capacity(wid, user_id, db)
    _limit_imports(user_id)
    # Release the read transaction during the fetch and check again before saving.
    db.rollback()
    source = public_sources.import_source(payload.url, payload.transcript)
    lock_owner(db, user_id)
    _check_capacity(wid, user_id, db)

    doc_id = uuid4()
    title = " ".join(source.title.split())[:255] or source.source_type
    stem = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "_", title).strip(". ") or source.source_type
    filename = stem[:251] + ".txt"
    raw = source.text.encode("utf-8")
    storage = StorageService(settings)
    path, digest, _ = storage.validate_and_store_document(wid, doc_id, filename, "text/plain", raw)
    doc = Document(
        id=doc_id,
        workspace_id=wid,
        original_filename=filename,
        display_name=title,
        source_type=source.source_type,
        source_url=source.url,
        external_id=source.external_id,
        duration_seconds=source.duration_seconds,
        stored_path=str(path),
        sha256_hash=digest,
        file_size_bytes=len(raw),
        is_selected=False,
        segments=[
            SourceSegment(
                workspace_id=wid, segment_kind="transcript", start_sec=line.start_sec,
                end_sec=line.end_sec, text=line.text, sort_order=index,
            )
            for index, line in enumerate(source.segments)
        ],
    )
    try:
        db.add(doc)
        db.commit()
    except Exception:
        db.rollback()
        storage.delete_file(path)
        raise
    background_tasks.add_task(process_document_ingestion, doc_id, settings)
    return DocumentOut.model_validate(doc)
