"""Workspace-scoped source upload, inspection, selection toggle, and deletion endpoints."""

from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import get_current_user_id, get_current_user_id_stream
from app.db.models import Document, DocumentPage, SourceSegment
from app.db.session import get_db
from app.schemas.document import (
    DocumentOut,
    DocumentPageOut,
    DocumentParagraphOut,
    DocumentSelectionUpdate,
    PageRange,
    SegmentKind,
    SourceSegmentOut,
    SourceSegmentUpdate,
    TimeRange,
    UploadRejectionOut,
    UploadResponseOut,
)
from app.services import source_segments
from app.services.ingestion_service import process_document_ingestion
from app.services.storage_service import StorageService
from app.services.vector_service import ACTIVE_DOCUMENT_STATUSES, VectorService, get_vector_service
from app.services.workspace_tree import lock_owner, require_ai_enabled, require_owned_workspace, require_unlocked

router = APIRouter(prefix="/workspaces/{wid}/documents", tags=["documents"])


def _require_workspace_document(
    wid: uuid.UUID,
    did: uuid.UUID,
    user_id: uuid.UUID,
    db: Session,
    *,
    writing: bool = False,
    ai: bool = False,
) -> Document:
    if writing:
        lock_owner(db, user_id)
    ws = require_owned_workspace(wid, user_id, db)
    if writing:
        require_unlocked(ws)
    if ai:
        require_ai_enabled(ws)
    doc = db.get(Document, did, populate_existing=True)
    if doc is None or doc.workspace_id != wid:
        raise AppError(
            code="WORKSPACE_FORBIDDEN",
            message="Document not found in this workspace.",
            status_code=404,
        )
    return doc


@router.get("", response_model=list[DocumentOut])
def list_documents(
    wid: uuid.UUID,
    q: str | None = Query(default=None),
    doc_status: str | None = Query(default=None, alias="status"),
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> list[DocumentOut]:
    require_owned_workspace(wid, user_id, db)
    stmt = select(Document).where(Document.workspace_id == wid)
    if doc_status:
        stmt = stmt.where(Document.status == doc_status)
    if q and (term := q.strip()):
        stmt = stmt.where(or_(
            Document.original_filename.icontains(term, autoescape=True),
            Document.display_name.icontains(term, autoescape=True),
        ))
    docs = db.scalars(stmt.order_by(Document.created_at.desc())).all()
    return [DocumentOut.model_validate(d) for d in docs]


@router.post("", response_model=UploadResponseOut, status_code=status.HTTP_202_ACCEPTED)
async def upload_documents(
    wid: uuid.UUID,
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(...),
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UploadResponseOut:
    ws = require_owned_workspace(wid, user_id, db)
    require_unlocked(ws)
    existing_count = int(
        db.scalar(select(func.count(Document.id)).where(Document.workspace_id == ws.id)) or 0
    )

    storage = StorageService(settings)
    uploaded: list[DocumentOut] = []
    rejected: list[UploadRejectionOut] = []

    for upload in files:
        raw_name = (upload.filename or "untitled.pdf").replace("\\", "/")
        filename = Path(raw_name).name or "untitled.pdf"
        if existing_count >= ws.max_docs:
            rejected.append(
                UploadRejectionOut(
                    filename=filename,
                    error_code="WORKSPACE_LIMIT_REACHED",
                    error_message=f"Workspace limit of {ws.max_docs} documents reached.",
                )
            )
            continue

        raw_bytes = await upload.read(settings.MAX_PDF_BYTES + 1)
        doc_id = uuid.uuid4()
        try:
            stored_path, sha256_hash, source_type = storage.validate_and_store_document(
                workspace_id=ws.id,
                document_id=doc_id,
                filename=filename,
                content_type=upload.content_type,
                payload=raw_bytes,
            )
        except AppError as exc:
            rejected.append(
                UploadRejectionOut(
                    filename=filename,
                    error_code=exc.code,
                    error_message=exc.message,
                )
            )
            continue

        doc = Document(
            id=doc_id,
            workspace_id=ws.id,
            original_filename=filename,
            source_type=source_type,
            stored_path=str(stored_path),
            sha256_hash=sha256_hash,
            file_size_bytes=len(raw_bytes),
            page_count=0,
            status="pending",
            indexing_progress=0,
            is_selected=False,
            chunk_count=0,
            indexed_at=None,
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)
        uploaded.append(DocumentOut.model_validate(doc))
        background_tasks.add_task(process_document_ingestion, doc.id, settings)
        existing_count += 1

    return UploadResponseOut(uploaded=uploaded, rejected=rejected)


@router.patch("/{did}", response_model=DocumentOut)
def toggle_document_selection(
    wid: uuid.UUID,
    did: uuid.UUID,
    payload: DocumentSelectionUpdate,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> DocumentOut:
    doc = _require_workspace_document(wid, did, user_id, db, writing=True)
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise AppError("VALIDATION_ERROR", "Specify a document property to change.", 422)
    if "is_selected" in updates and doc.status not in ACTIVE_DOCUMENT_STATUSES:
        raise AppError(
            code="DOCUMENT_NOT_READY",
            message="Only ready or low-quality-warning documents can be selected as active sources.",
            status_code=400,
            details={"status": doc.status},
        )
    scope = payload.scope_range_json
    if isinstance(scope, PageRange):
        if doc.source_type == "youtube" or not scope.page_start <= scope.page_end <= doc.page_count:
            raise AppError("INVALID_SOURCE_RANGE", "Choose a valid range of pages in this document.", 422)
    elif isinstance(scope, TimeRange):
        if doc.source_type != "youtube" or not scope.start_sec < scope.end_sec <= (doc.duration_seconds or 0):
            raise AppError("INVALID_SOURCE_RANGE", "Choose a valid time window in this video.", 422)
    for field, value in updates.items():
        setattr(doc, field, value)
    db.commit()
    db.refresh(doc)
    return DocumentOut.model_validate(doc)


@router.post("/{did}/reprocess", response_model=DocumentOut, status_code=status.HTTP_202_ACCEPTED)
def reprocess_document(
    wid: uuid.UUID,
    did: uuid.UUID,
    background_tasks: BackgroundTasks,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    vector_service: VectorService = Depends(get_vector_service),
) -> DocumentOut:
    doc = _require_workspace_document(wid, did, user_id, db, writing=True)
    selected = source_segments.prepare_reindex(db, doc, settings, vector_service)
    background_tasks.add_task(process_document_ingestion, did, settings, selected)
    return DocumentOut.model_validate(doc)


@router.get("/{did}/segments", response_model=list[SourceSegmentOut])
def get_segments(
    wid: uuid.UUID,
    did: uuid.UUID,
    kind: SegmentKind | None = None,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> list[SourceSegment]:
    doc = _require_workspace_document(wid, did, user_id, db)
    return source_segments.list_segments(db, doc, kind)


@router.patch("/{did}/segments", response_model=list[SourceSegmentOut])
def edit_transcript(
    wid: uuid.UUID,
    did: uuid.UUID,
    payload: SourceSegmentUpdate,
    background_tasks: BackgroundTasks,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    vector_service: VectorService = Depends(get_vector_service),
) -> list[SourceSegment]:
    doc = _require_workspace_document(wid, did, user_id, db, writing=True)
    selected = source_segments.prepare_reindex(db, doc, settings, vector_service, edit=payload)
    background_tasks.add_task(process_document_ingestion, did, settings, selected)
    return source_segments.list_segments(db, doc)


@router.post("/{did}/chapters/generate", response_model=list[SourceSegmentOut])
def generate_chapters(
    wid: uuid.UUID,
    did: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[SourceSegment]:
    doc = _require_workspace_document(wid, did, user_id, db, writing=True, ai=True)
    if doc.status not in ACTIVE_DOCUMENT_STATUSES:
        raise AppError("DOCUMENT_NOT_READY", "Finish indexing this video before generating chapters.", 409)
    signature = doc.sha256_hash, doc.scope_range_json
    chapters = source_segments.generate_chapters(db, doc, user_id, settings)
    # Generation released our transaction. Recheck permissions and source content.
    doc = _require_workspace_document(wid, did, user_id, db, writing=True, ai=True)
    if doc.status not in ACTIVE_DOCUMENT_STATUSES or (doc.sha256_hash, doc.scope_range_json) != signature:
        raise AppError("SOURCE_CHANGED", "The transcript or time window changed. Generate chapters again.", 409)
    source_segments.replace_chapters(db, doc, chapters)
    return source_segments.list_segments(db, doc)


@router.get("/{did}/file")
def stream_document_file(
    wid: uuid.UUID,
    did: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id_stream),
    db: Session = Depends(get_db),
) -> FileResponse:
    doc = _require_workspace_document(wid, did, user_id, db)
    file_path = Path(doc.stored_path)
    if not file_path.is_file():
        raise AppError(
            code="DOCUMENT_NOT_FOUND",
            message="Stored source file is missing on disk.",
            status_code=404,
        )
    pdf = doc.source_type == "pdf"
    return FileResponse(
        path=file_path,
        media_type="application/pdf" if pdf else "text/plain",
        filename=doc.original_filename,
        content_disposition_type="inline" if pdf else "attachment",
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"},
    )


def _derive_section_title(cleaned_text: str, page_number: int) -> str:
    for line in cleaned_text.splitlines():
        candidate = line.strip()
        if candidate and len(candidate) <= 90 and not candidate.endswith("."):
            return candidate
    return f"Page {page_number}"


@router.get("/{did}/pages/{page_number}", response_model=DocumentPageOut)
def get_document_page(
    wid: uuid.UUID,
    did: uuid.UUID,
    page_number: int,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> DocumentPageOut:
    doc = _require_workspace_document(wid, did, user_id, db)
    page = db.scalar(
        select(DocumentPage).where(
            DocumentPage.document_id == doc.id,
            DocumentPage.page_number == page_number,
        )
    )
    if page is None:
        raise AppError(
            code="PAGE_NOT_FOUND",
            message=f"Page {page_number} was not found for this document.",
            status_code=404,
        )
    blocks = [b.strip() for b in page.cleaned_text.split("\n\n") if b.strip()]
    if not blocks and page.cleaned_text.strip():
        blocks = [page.cleaned_text.strip()]
    paragraphs = [
        DocumentParagraphOut(id=f"{doc.id}_p{page.page_number}_{idx}", text=blk)
        for idx, blk in enumerate(blocks)
    ]
    return DocumentPageOut(
        document_id=doc.id,
        file_name=doc.original_filename,
        page_number=page.page_number,
        total_pages=doc.page_count,
        section_title=_derive_section_title(page.cleaned_text, page.page_number),
        course_header=f"{doc.original_filename} · Page {page.page_number} of {doc.page_count}",
        quality_flag="sparse" if page.quality_flag == "sparse" else "ok",
        cleaned_text=page.cleaned_text,
        paragraphs=paragraphs,
    )


@router.delete("/{did}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    wid: uuid.UUID,
    did: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    vector_service: VectorService = Depends(get_vector_service),
) -> None:
    doc = _require_workspace_document(wid, did, user_id, db, writing=True)
    vector_service.delete_document_chunks(doc.id)
    StorageService(settings).delete_file(doc.stored_path)
    db.delete(doc)
    db.commit()
    return None
