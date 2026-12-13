"""Deterministic page-preserving text chunking service (POC-2 / Rules.md §4)."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Any

from app.services.pdf_service import ExtractedPageData

DEFAULT_CHUNK_SIZE = 900
DEFAULT_CHUNK_OVERLAP = 120


@dataclass(frozen=True)
class ChunkRecord:
    chunk_id: str
    workspace_id: str
    document_id: str
    file_name: str
    page_number: int
    chunk_index: int
    char_start: int
    char_end: int
    text: str

    def to_metadata(self) -> dict[str, Any]:
        """Return canonical ChromaDB chunk metadata (Architecture.md §7.2)."""
        return {
            "workspace_id": self.workspace_id,
            "document_id": self.document_id,
            "file_name": self.file_name,
            "page_number": self.page_number,
            "chunk_id": self.chunk_id,
            "chunk_index": self.chunk_index,
            "char_start": self.char_start,
            "char_end": self.char_end,
        }


class ChunkingService:
    """Splits cleaned PDF pages into deterministic overlapping chunks with canonical metadata."""

    def __init__(
        self,
        chunk_size: int = DEFAULT_CHUNK_SIZE,
        chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
    ) -> None:
        if chunk_size <= 0:
            raise ValueError("chunk_size must be positive.")
        if chunk_overlap < 0 or chunk_overlap >= chunk_size:
            raise ValueError("chunk_overlap must be >= 0 and smaller than chunk_size.")
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap

    def chunk_pages(
        self,
        workspace_id: uuid.UUID | str,
        document_id: uuid.UUID | str,
        file_name: str,
        pages: list[ExtractedPageData],
    ) -> list[ChunkRecord]:
        ws_str = str(workspace_id)
        doc_str = str(document_id)
        records: list[ChunkRecord] = []

        for page in pages:
            text = page.cleaned_text
            if not text or not text.strip():
                continue

            start = 0
            chunk_idx = 0
            text_len = len(text)
            while start < text_len:
                raw_end = min(text_len, start + self.chunk_size)
                end = raw_end
                if raw_end < text_len:
                    min_break = start + int(self.chunk_size * 0.85)
                    break_pos = max(
                        text.rfind("\n", min_break, raw_end),
                        text.rfind(" ", min_break, raw_end),
                    )
                    if break_pos > start:
                        end = break_pos

                snippet = text[start:end].strip()
                if snippet:
                    records.append(
                        ChunkRecord(
                            chunk_id=f"{doc_str}_p{page.page_number}_c{chunk_idx}",
                            workspace_id=ws_str,
                            document_id=doc_str,
                            file_name=file_name,
                            page_number=page.page_number,
                            chunk_index=chunk_idx,
                            char_start=start,
                            char_end=end,
                            text=snippet,
                        )
                    )
                    chunk_idx += 1

                if end >= text_len:
                    break
                next_start = end - self.chunk_overlap
                start = next_start if next_start > start else end

        return records
