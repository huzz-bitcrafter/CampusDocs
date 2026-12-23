"""Background source ingestion pipeline: extracting -> chunking -> embedding -> indexing."""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings
from app.core.errors import AppError
from app.db.models import Document, DocumentPage, SourceSegment
from app.db.session import create_db_engine
from app.services.chunking_service import ChunkRecord, ChunkingService
from app.services.embedding_service import get_shared_embedding_service
from app.services.pdf_service import ExtractedPageData, ExtractionOutput, PdfService
from app.services.text_ingestion import TEXT_SOURCE_TYPES, extract_text_pages
from app.services.vector_service import get_shared_vector_service

logger = logging.getLogger("campusdocs.ingestion")

_TRANSCRIPT_WINDOW_CHARS = 650
_TRANSCRIPT_OVERLAP_CHARS = 120


def _chunk_transcript_segments(
    workspace_id: uuid.UUID,
    document_id: uuid.UUID,
    file_name: str,
    segments: list[SourceSegment],
) -> tuple[list[ChunkRecord], dict[str, dict[str, float]]]:
    """Group short caption cues into overlapping windows anchored to the first cue's page/time."""
    chunker = ChunkingService()
    chunks: list[ChunkRecord] = []
    chunk_timing: dict[str, dict[str, float]] = {}
    idx = 0
    n = len(segments)
    pos = 0
    while pos < n:
        seg = segments[pos]
        if len(seg.text) > chunker.chunk_size:
            page_num = seg.sort_order + 1
            sub_chunks = chunker.chunk_pages(
                workspace_id=workspace_id,
                document_id=document_id,
                file_name=file_name,
                pages=[ExtractedPageData(page_number=page_num, raw_char_count=len(seg.text), cleaned_text=seg.text, quality_flag="ok")],
            )
            for sc in sub_chunks:
                cid = f"{document_id}_p{page_num}_c{idx}"
                chunks.append(ChunkRecord(
                    chunk_id=cid, workspace_id=str(workspace_id), document_id=str(document_id),
                    file_name=file_name, page_number=page_num, chunk_index=idx,
                    char_start=sc.char_start, char_end=sc.char_end, text=sc.text,
                ))
                chunk_timing[cid] = {"start_sec": float(seg.start_sec), "end_sec": float(seg.end_sec)}
                idx += 1
            pos += 1
            continue

        window: list[SourceSegment] = []
        total_len = 0
        end_pos = pos
        while end_pos < n:
            cand = segments[end_pos]
            cand_text = cand.text.strip()
            if window and (len(cand.text) > chunker.chunk_size or total_len + len(cand_text) + 1 > _TRANSCRIPT_WINDOW_CHARS):
                break
            window.append(cand)
            total_len += len(cand_text) + (1 if len(window) > 1 else 0)
            end_pos += 1

        joined = " ".join(s.text.strip() for s in window if s.text.strip())
        if joined:
            page_num = window[0].sort_order + 1
            cid = f"{document_id}_p{page_num}_c{idx}"
            chunks.append(ChunkRecord(
                chunk_id=cid, workspace_id=str(workspace_id), document_id=str(document_id),
                file_name=file_name, page_number=page_num, chunk_index=idx,
                char_start=0, char_end=len(joined), text=joined,
            ))
            chunk_timing[cid] = {
                "start_sec": float(window[0].start_sec),
                "end_sec": float(window[-1].end_sec),
            }
            idx += 1

        if end_pos >= n:
            break
        # Slide forward while retaining ~_TRANSCRIPT_OVERLAP_CHARS of trailing context.
        next_pos = end_pos
        kept = 0
        while next_pos - 1 > pos and kept + len(segments[next_pos - 1].text) <= _TRANSCRIPT_OVERLAP_CHARS:
            next_pos -= 1
            kept += len(segments[next_pos].text) + 1
        pos = next_pos
    return chunks, chunk_timing


def process_document_ingestion(doc_id: uuid.UUID, settings: Settings, selected_on_success: bool = True) -> None:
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

        text_source = doc.source_type in TEXT_SOURCE_TYPES.values() or doc.source_type in ("youtube", "web")
        transcript_segments: list[SourceSegment] = []
        timing: dict[int, dict[str, float]] = {}
        try:
            path = Path(doc.stored_path)
            if doc.source_type == "youtube":
                transcript_segments = list(db.scalars(
                    select(SourceSegment)
                    .where(SourceSegment.document_id == doc.id,
                           SourceSegment.workspace_id == doc.workspace_id,
                           SourceSegment.segment_kind == "transcript")
                    .order_by(SourceSegment.sort_order)
                ).all())
                if not transcript_segments:
                    raise AppError("TRANSCRIPT_UNAVAILABLE", "A transcript is required for indexing.", 422)
                pages = []
                for segment in transcript_segments:
                    number = segment.sort_order + 1
                    pages.append(ExtractedPageData(page_number=number, raw_char_count=len(segment.text),
                                                   cleaned_text=segment.text, quality_flag="ok"))
                    timing[number] = {"start_sec": segment.start_sec, "end_sec": segment.end_sec}
                extraction = ExtractionOutput(page_count=len(pages), status="ready", pages=pages)
            elif text_source:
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
            chunk_timing: dict[str, dict[str, float]] = {}
            if doc.source_type == "youtube":
                chunks, chunk_timing = _chunk_transcript_segments(
                    workspace_id=doc.workspace_id,
                    document_id=doc.id,
                    file_name=doc.original_filename,
                    segments=transcript_segments,
                )
            else:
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
                        metadatas=[
                            {**chunk.to_metadata(), "source_type": doc.source_type,
                             **chunk_timing.get(chunk.chunk_id, timing.get(chunk.page_number, {}))}
                            for chunk in batch
                        ],
                    )

            doc.status = extraction.status
            doc.indexing_progress = 100
            doc.chunk_count = len(chunks)
            doc.is_selected = selected_on_success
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
