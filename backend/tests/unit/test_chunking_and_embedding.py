"""Unit tests for ChunkingService determinism, metadata completeness, and EmbeddingService."""

from __future__ import annotations

import math
import uuid
from pathlib import Path

import pytest

from app.services.chunking_service import (
    DEFAULT_CHUNK_OVERLAP,
    DEFAULT_CHUNK_SIZE,
    ChunkingService,
)
from app.services.embedding_service import EmbeddingService
from app.services.pdf_service import ExtractedPageData
from app.services.vector_service import VectorService


def test_chunking_determinism_and_canonical_metadata() -> None:
    wid = uuid.uuid4()
    did = uuid.uuid4()
    long_text = " ".join(
        f"Sentence {i}: TCP slow start increases cwnd exponentially per RTT until ssthresh."
        for i in range(45)
    )
    pages = [
        ExtractedPageData(page_number=1, raw_char_count=len(long_text), cleaned_text=long_text, quality_flag="ok"),
        ExtractedPageData(page_number=2, raw_char_count=0, cleaned_text="", quality_flag="sparse"),
        ExtractedPageData(page_number=3, raw_char_count=80, cleaned_text="Congestion avoidance grows linearly.", quality_flag="sparse"),
    ]

    svc = ChunkingService()
    assert svc.chunk_size == DEFAULT_CHUNK_SIZE == 900
    assert svc.chunk_overlap == DEFAULT_CHUNK_OVERLAP == 120

    run1 = svc.chunk_pages(wid, did, "unit3_tcp.pdf", pages)
    run2 = svc.chunk_pages(wid, did, "unit3_tcp.pdf", pages)
    assert run1 == run2
    assert len(run1) >= 4

    expected_keys = {
        "workspace_id",
        "document_id",
        "file_name",
        "page_number",
        "chunk_id",
        "chunk_index",
        "char_start",
        "char_end",
    }
    for ch in run1:
        meta = ch.to_metadata()
        assert set(meta.keys()) == expected_keys
        assert meta["workspace_id"] == str(wid)
        assert meta["document_id"] == str(did)
        assert meta["file_name"] == "unit3_tcp.pdf"
        assert meta["chunk_id"] == f"{did}_p{ch.page_number}_c{ch.chunk_index}"
        assert 0 <= ch.char_start < ch.char_end
        assert len(ch.text) <= 900

    # Verify overlap exists between consecutive chunks on page 1
    p1_chunks = [c for c in run1 if c.page_number == 1]
    assert len(p1_chunks) >= 2
    assert p1_chunks[1].char_start < p1_chunks[0].char_end


def test_chunking_rejects_invalid_params() -> None:
    with pytest.raises(ValueError):
        ChunkingService(chunk_size=100, chunk_overlap=100)
    with pytest.raises(ValueError):
        ChunkingService(chunk_size=0, chunk_overlap=0)


def test_embedding_service_produces_384d_unit_vectors() -> None:
    emb_svc = EmbeddingService(batch_size=32)
    vecs = emb_svc.embed_texts(
        [
            "TCP congestion control uses slow start and fast recovery.",
            "B+ Tree leaf nodes contain pointers to data records.",
        ]
    )
    assert len(vecs) == 2
    for v in vecs:
        assert len(v) == 384
        norm = math.sqrt(sum(x * x for x in v))
        assert abs(norm - 1.0) < 1e-3


def test_vector_service_rejects_incomplete_metadata(tmp_path: Path) -> None:
    vec_svc = VectorService(persist_dir=tmp_path / "chroma", collection_name="test_meta_check")
    with pytest.raises(ValueError, match="canonical metadata"):
        vec_svc.upsert_chunks(
            ids=["c1"],
            documents=["sample"],
            embeddings=[[1.0, 0.0, 0.0]],
            metadatas=[{"workspace_id": "w1", "document_id": "d1"}],
        )
