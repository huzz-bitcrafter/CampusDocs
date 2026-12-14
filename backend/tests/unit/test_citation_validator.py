"""Unit tests for CitationValidator and RagService threshold/prompt-variant behavior."""

from __future__ import annotations

import uuid
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import hash_password
from app.db.models import Document, User, Workspace
from app.services.llm_service import GeminiClient, GeminiTransportResponse, SlidingWindowRateLimiter
from app.services.rag_service import (
    INSUFFICIENT_EVIDENCE_MESSAGE,
    CitationValidator,
    RagService,
)
from app.services.vector_service import VectorService


def _unit_vec(axis: int, dim: int = 8) -> list[float]:
    v = [0.0] * dim
    v[axis] = 1.0
    return v


class _FixedEmbeddingService:
    def __init__(self, vec: list[float]) -> None:
        self._vec = vec

    def embed_query(self, query: str) -> list[float]:
        return self._vec


def test_citation_validator_strips_fabricated_markers_and_builds_canonical_citations() -> None:
    chunks = [
        {
            "document_id": "doc-1",
            "file_name": "Unit3_TCP.pdf",
            "page_number": 4,
            "chunk_id": "doc-1_p4_c0",
            "excerpt": "TCP slow start initializes cwnd to 1 MSS and doubles per RTT.",
            "score": 0.87,
        },
        {
            "document_id": "doc-2",
            "file_name": "Unit4_UDP.pdf",
            "page_number": 2,
            "chunk_id": "doc-2_p2_c0",
            "excerpt": "UDP uses an 8-byte header with no connection setup.",
            "score": 0.74,
        },
    ]

    validator = CitationValidator()
    out = validator.validate(
        "TCP doubles cwnd during slow start [1], unlike UDP [2], and bogus claims [9] [0].",
        chunks,
    )
    assert out.insufficient_evidence is False
    assert out.stripped_markers == [9, 0]
    assert "[9]" not in out.answer
    assert "[0]" not in out.answer
    assert "[1]" in out.answer and "[2]" in out.answer
    assert len(out.citations) == 2
    assert out.citations[0] == {
        "index": 1,
        "document_id": "doc-1",
        "file_name": "Unit3_TCP.pdf",
        "page_number": 4,
        "chunk_id": "doc-1_p4_c0",
        "excerpt": "TCP slow start initializes cwnd to 1 MSS and doubles per RTT.",
        "score": 0.87,
    }


def test_citation_validator_refusal_paths() -> None:
    chunks = [
        {
            "document_id": "doc-1",
            "file_name": "Unit3_TCP.pdf",
            "page_number": 4,
            "chunk_id": "doc-1_p4_c0",
            "excerpt": "TCP slow start.",
            "score": 0.8,
        }
    ]
    validator = CitationValidator()

    # Model-signaled insufficiency
    r1 = validator.validate("INSUFFICIENT_EVIDENCE", chunks)
    assert r1.insufficient_evidence is True
    assert r1.citations == []
    assert r1.answer == INSUFFICIENT_EVIDENCE_MESSAGE

    # Only fabricated marker -> stripped & refused with empty citations
    r2 = validator.validate("Unverified fact [9].", chunks)
    assert r2.insufficient_evidence is True
    assert r2.citations == []
    assert r2.stripped_markers == [9]
    assert "[9]" not in r2.answer


def test_rag_service_threshold_boundary_and_selected_context(
    tmp_path: Path,
    test_settings: Settings,
    db_session: Session,
) -> None:
    user = User(
        email="rag_unit@campus.edu",
        full_name="RAG Tester",
        password_hash=hash_password("Password123!"),
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    ws = Workspace(user_id=user.id, name="CN", subject_code="EC701")
    db_session.add(ws)
    db_session.commit()
    db_session.refresh(ws)

    doc = Document(
        workspace_id=ws.id,
        original_filename="tcp.pdf",
        stored_path="/tmp/tcp.pdf",
        sha256_hash="f" * 64,
        file_size_bytes=512,
        status="ready",
        is_selected=True,
    )
    db_session.add(doc)
    db_session.commit()
    db_session.refresh(doc)

    vec_svc = VectorService(persist_dir=tmp_path / "chroma", collection_name="test_rag_thresh")
    vec_svc.upsert_chunks(
        ids=[f"{doc.id}_p1_c0"],
        documents=["TCP slow start doubles cwnd exponentially each RTT until ssthresh."],
        embeddings=[[1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]],
        metadatas=[
            {
                "workspace_id": str(ws.id),
                "document_id": str(doc.id),
                "file_name": "tcp.pdf",
                "page_number": 1,
                "chunk_id": f"{doc.id}_p1_c0",
                "chunk_index": 0,
                "char_start": 0,
                "char_end": 68,
            }
        ],
    )

    transport_calls: list[dict[str, str]] = []

    def stub_transport(
        model_name: str,
        user_prompt: str,
        system_instruction: str,
        temperature: float,
        max_output_tokens: int,
    ) -> GeminiTransportResponse:
        transport_calls.append({"prompt": user_prompt, "system": system_instruction})
        return GeminiTransportResponse(
            text="Slow start doubles cwnd each RTT [1] and never cites [9].",
            prompt_tokens=110,
            completion_tokens=16,
        )

    llm_client = GeminiClient(
        settings=test_settings,
        limiter=SlidingWindowRateLimiter(),
        transport=stub_transport,
    )

    # 1. Below MIN_SIMILARITY_THRESHOLD (0.28): query vector yields cosine ~0.1957 (< 0.28) -> bypasses Gemini!
    # cos(theta) = 0.1957 -> [0.1957, sqrt(1 - 0.1957^2), 0, ...]
    low_x = 0.1957
    low_y = (1.0 - low_x**2) ** 0.5
    rag_low = RagService(
        settings=test_settings,
        embedding_service=_FixedEmbeddingService([low_x, low_y, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]),  # type: ignore[arg-type]
        vector_service=vec_svc,
        llm_client=llm_client,
    )
    refusal = rag_low.answer_query(db_session, user.id, ws.id, "Who won the ICC World Cup?")
    assert refusal.insufficient_evidence is True
    assert refusal.citations == []
    assert refusal.model_name == "precheck-bypass"
    assert refusal.best_similarity < test_settings.MIN_SIMILARITY_THRESHOLD
    assert len(transport_calls) == 0

    # 2. At/above MIN_SIMILARITY_THRESHOLD (0.29 >= 0.28) with selected_context quick action -> calls Gemini + strips [9]
    ok_x = 0.29
    ok_y = (1.0 - ok_x**2) ** 0.5
    rag_ok = RagService(
        settings=test_settings,
        embedding_service=_FixedEmbeddingService([ok_x, ok_y, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]),  # type: ignore[arg-type]
        vector_service=vec_svc,
        llm_client=llm_client,
    )
    ans = rag_ok.answer_query(
        db_session,
        user.id,
        ws.id,
        "Explain slow start",
        selected_context={
            "document_id": str(doc.id),
            "file_name": "tcp.pdf",
            "page_number": 1,
            "excerpt": "slow start doubles cwnd",
            "action": "Explain",
        },
    )
    assert ans.insufficient_evidence is False
    assert "[9]" not in ans.answer
    assert len(ans.citations) == 1
    assert ans.citations[0]["file_name"] == "tcp.pdf"
    assert len(transport_calls) == 1
    assert "Explanation" in transport_calls[0]["system"]
    assert "Explain" in transport_calls[0]["prompt"]

    # 3. Overview study prompt below raw cosine threshold still reaches Gemini cleanly (not precheck-bypass)
    ans_overview = rag_low.answer_query(
        db_session,
        user.id,
        ws.id,
        "List key formulas and definitions with exact PDF page citations.",
    )
    assert ans_overview.insufficient_evidence is False
    assert ans_overview.model_name == test_settings.GEMINI_MODEL
    assert len(ans_overview.citations) == 1
    assert len(transport_calls) == 2

    # 4. Out-of-scope summary prompt reaches Gemini and still refuses when Gemini emits INSUFFICIENT_EVIDENCE
    def _refusal_transport(
        model_name: str,
        user_prompt: str,
        system_instruction: str,
        temperature: float,
        max_output_tokens: int,
    ) -> GeminiTransportResponse:
        return GeminiTransportResponse(text="INSUFFICIENT_EVIDENCE", prompt_tokens=15, completion_tokens=3)

    rag_oos_summary = RagService(
        settings=test_settings,
        embedding_service=_FixedEmbeddingService([low_x, low_y, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]),  # type: ignore[arg-type]
        vector_service=vec_svc,
        llm_client=GeminiClient(settings=test_settings, limiter=SlidingWindowRateLimiter(), transport=_refusal_transport),
    )
    oos_summary_res = rag_oos_summary.answer_query(
        db_session,
        user.id,
        ws.id,
        "Summarize the 2023 Cricket World Cup final.",
    )
    assert oos_summary_res.insufficient_evidence is True
    assert oos_summary_res.citations == []
