"""Background PDF ingestion pipeline: extracting -> chunking -> embedding -> indexing."""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import delete
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings
from app.core.errors import AppError
from app.db.models import Document, DocumentPage
from app.db.session import create_db_engine
from app.services.chunking_service import ChunkingService
from app.services.embedding_service import get_shared_embedding_service
from app.services.pdf_service import PdfService
from app.services.vector_service import get_shared_vector_service

logger = logging.getLogger("campusdocs.ingestion")


def process_document_ingestion(doc_id: uuid.UUID, settings: Settings) -> None:
    """Execute background extraction, page storage, chunking, embedding, and Chroma indexing."""
    engine = create_db_engine(settings.DATABASE_URL)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()
    try:
        doc = db.get(Document, doc_id)
        if doc is None:
            return

        doc.status = "extracting"
        doc.indexing_progress = 20
        doc.error_code = None
        doc.error_message = None
        db.add(doc)
        db.commit()

        pdf_svc = PdfService()
        try:
            extraction = pdf_svc.extract_pages(Path(doc.stored_path), doc.original_filename)
        except AppError as exc:
            doc.status = "failed"
            doc.indexing_progress = 0
            doc.is_selected = False
            doc.error_code = exc.code
            doc.error_message = exc.message
            db.add(doc)
            db.commit()
            return
        except Exception:
            logger.exception("Unexpected failure extracting document_id=%s", doc_id)
            doc.status = "failed"
            doc.indexing_progress = 0
            doc.is_selected = False
            doc.error_code = "PDF_EXTRACTION_FAILED"
            doc.error_message = "Failed to extract text from uploaded PDF."
            db.add(doc)
            db.commit()
            return

        db.execute(delete(DocumentPage).where(DocumentPage.document_id == doc.id))
        for page in extraction.pages:
            db.add(
                DocumentPage(
                    document_id=doc.id,
                    page_number=page.page_number,
                    raw_char_count=page.raw_char_count,
                    cleaned_text=page.cleaned_text,
                    quality_flag=page.quality_flag,
                )
            )
        doc.page_count = extraction.page_count
        doc.status = "indexing"
        doc.indexing_progress = 55
        db.add(doc)
        db.commit()

        try:
            chunks = ChunkingService().chunk_pages(
                workspace_id=doc.workspace_id,
                document_id=doc.id,
                file_name=doc.original_filename,
                pages=extraction.pages,
            )
            if chunks:
                doc.indexing_progress = 75
                db.add(doc)
                db.commit()

                embeddings = get_shared_embedding_service(
                    model_name=settings.EMBEDDING_MODEL,
                    batch_size=32,
                ).embed_texts([c.text for c in chunks])

                get_shared_vector_service(settings.chroma_root).upsert_chunks(
                    ids=[c.chunk_id for c in chunks],
                    documents=[c.text for c in chunks],
                    embeddings=embeddings,
                    metadatas=[c.to_metadata() for c in chunks],
                )

            doc.status = extraction.status
            doc.indexing_progress = 100
            doc.chunk_count = len(chunks)
            doc.is_selected = True
            doc.indexed_at = datetime.now(timezone.utc)
            db.add(doc)
            db.commit()
        except Exception:
            logger.exception("Unexpected failure indexing document_id=%s", doc_id)
            doc.status = "failed"
            doc.indexing_progress = 0
            doc.is_selected = False
            doc.error_code = "INDEXING_FAILED"
            doc.error_message = "Failed to index document chunks for semantic retrieval."
            db.add(doc)
            db.commit()
    finally:
        db.close()
        engine.dispose()
