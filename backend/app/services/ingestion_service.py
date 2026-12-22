"""Background source ingestion pipeline: extracting -> chunking -> embedding -> indexing."""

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
from app.services.text_ingestion import TEXT_SOURCE_TYPES, extract_text_pages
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

        text_source = doc.source_type in TEXT_SOURCE_TYPES.values()
        try:
            path = Path(doc.stored_path)
            if text_source:
                extraction = extract_text_pages(path.read_bytes())
            else:
                extraction = PdfService().extract_pages(path, doc.original_filename)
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
            doc.error_code = "TEXT_EXTRACTION_FAILED" if text_source else "PDF_EXTRACTION_FAILED"
            doc.error_message = "Failed to extract text from the uploaded document."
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

        vectors = None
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

                embedder = get_shared_embedding_service(model_name=settings.EMBEDDING_MODEL, batch_size=32)
                vectors = get_shared_vector_service(settings.chroma_root)
                # Dense text files can exceed Chroma's maximum upsert batch.
                for start in range(0, len(chunks), 512):
                    batch = chunks[start:start + 512]
                    texts = [chunk.text for chunk in batch]
                    vectors.upsert_chunks(
                        ids=[chunk.chunk_id for chunk in batch],
                        documents=texts,
                        embeddings=embedder.embed_texts(texts),
                        metadatas=[{**chunk.to_metadata(), "source_type": doc.source_type} for chunk in batch],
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
            db.rollback()
            if vectors is not None:
                try:
                    vectors.delete_document_chunks(doc_id)
                except Exception:
                    logger.exception("Unable to remove partial vectors for document_id=%s", doc_id)
            # The page or source may have been removed during embedding.
            doc = db.get(Document, doc_id)
            if doc is None:
                return
            doc.chunk_count = 0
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
