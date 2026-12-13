"""Workspace-scoped PDF upload, inspection, selection toggle, and deletion endpoints."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.workspaces import require_owned_workspace
from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.security import get_current_user_id
from app.db.models import Document, DocumentPage
from app.db.session import get_db
from app.schemas.document import (
    DocumentOut,
    DocumentPageOut,
    DocumentParagraphOut,
    DocumentSelectionUpdate,
    UploadRejectionOut,
    UploadResponseOut,
)
from app.services.pdf_service import PdfService
from app.services.storage_service import StorageService
from app.services.vector_service import VectorService

router = APIRouter(prefix="/workspaces/{wid}/documents", tags=["documents"])


def _require_workspace_document(
    wid: uuid.UUID,
    did: uuid.UUID,
    user_id: uuid.UUID,
    db: Session,
) -> Document:
    require_owned_workspace(wid, user_id, db)
    doc = db.get(Document, did)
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
    if q:
        stmt = stmt.where(Document.original_filename.ilike(f"%{q.strip()}%"))
    docs = db.scalars(stmt.order_by(Document.created_at.desc())).all()
    return [DocumentOut.model_validate(d) for d in docs]


@router.post("", response_model=UploadResponseOut, status_code=status.HTTP_202_ACCEPTED)
async def upload_documents(
    wid: uuid.UUID,
    files: list[UploadFile] = File(...),
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UploadResponseOut:
    ws = require_owned_workspace(wid, user_id, db)
    existing_count = int(
        db.scalar(select(func.count(Document.id)).where(Document.workspace_id == ws.id)) or 0
    )

    storage = StorageService(settings)
    pdf_svc = PdfService()
    uploaded: list[DocumentOut] = []
    rejected: list[UploadRejectionOut] = []

    for upload in files:
        filename = upload.filename or "untitled.pdf"
        if existing_count >= ws.max_docs:
            rejected.append(
                UploadRejectionOut(
                    filename=filename,
                    error_code="WORKSPACE_LIMIT_REACHED",
                    error_message=f"Workspace limit of {ws.max_docs} PDFs reached.",
                )
            )
            continue

        raw_bytes = await upload.read()
        doc_id = uuid.uuid4()
        stored_path: Path | None = None
        try:
            stored_path, sha256_hash = storage.validate_and_store_pdf(
                workspace_id=ws.id,
                document_id=doc_id,
                filename=filename,
                content_type=upload.content_type,
                payload=raw_bytes,
            )
            extraction = pdf_svc.extract_pages(stored_path, filename)
        except AppError as exc:
            if stored_path is not None:
                storage.delete_file(stored_path)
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
            stored_path=str(stored_path),
            sha256_hash=sha256_hash,
            file_size_bytes=len(raw_bytes),
            page_count=extraction.page_count,
            status=extraction.status,
            indexing_progress=100,
            is_selected=True,
            chunk_count=0,
            indexed_at=datetime.now(timezone.utc),
        )
        db.add(doc)
        for p in extraction.pages:
            db.add(
                DocumentPage(
                    document_id=doc.id,
                    page_number=p.page_number,
                    raw_char_count=p.raw_char_count,
                    cleaned_text=p.cleaned_text,
                    quality_flag=p.quality_flag,
                )
            )
        db.commit()
        db.refresh(doc)
        uploaded.append(DocumentOut.model_validate(doc))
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
    doc = _require_workspace_document(wid, did, user_id, db)
    doc.is_selected = payload.is_selected
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return DocumentOut.model_validate(doc)


@router.get("/{did}/file")
def stream_document_pdf(
    wid: uuid.UUID,
    did: uuid.UUID,
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> FileResponse:
    doc = _require_workspace_document(wid, did, user_id, db)
    file_path = Path(doc.stored_path)
    if not file_path.exists():
        raise AppError(
            code="DOCUMENT_NOT_FOUND",
            message="Stored PDF file is missing on disk.",
            status_code=404,
        )
    return FileResponse(path=file_path, media_type="application/pdf", filename=doc.original_filename)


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
    paragraphs = [
        DocumentParagraphOut(id=f"{doc.id}_p{page.page_number}_{idx}", text=blk)
        for idx, blk in enumerate(blocks)
    ]
    return DocumentPageOut(
        document_id=doc.id,
        file_name=doc.original_filename,
        page_number=page.page_number,
        total_pages=doc.page_count,
        section_title=f"Page {page.page_number}",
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
) -> None:
    doc = _require_workspace_document(wid, did, user_id, db)
    VectorService(settings.chroma_root).delete_document_chunks(doc.id)
    StorageService(settings).delete_file(doc.stored_path)
    db.delete(doc)
    db.commit()
    return None
