"""Integration tests for background ingestion pipeline (extract -> chunk -> embed -> index)."""

from __future__ import annotations

import uuid

import pymupdf
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import DocumentPage
from app.services.vector_service import VectorService


def _register(client: TestClient, email: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "Ingestion Tester", "password": "Password123!"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _make_multipage_pdf(pages: list[str]) -> bytes:
    doc = pymupdf.open()
    for text in pages:
        page = doc.new_page()
        page.insert_text((72, 72), text)
    raw = doc.tobytes()
    doc.close()
    return raw


def test_upload_triggers_background_ingestion_ready_and_vectors(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
) -> None:
    headers = _register(client, "ingest_ok@campus.edu")
    ws = client.post(
        "/api/v1/workspaces",
        json={"name": "Computer Networks", "subject_code": "EC701"},
        headers=headers,
    ).json()
    wid = ws["id"]

    page_texts = [
        "Unit 3 Lecture Notes\n\n" + ("TCP slow start initializes cwnd to one MSS and doubles each RTT. " * 25),
        "Unit 3 Lecture Notes\n\n" + ("Congestion avoidance increments cwnd additively upon receiving ACKs. " * 20),
    ]
    pdf_bytes = _make_multipage_pdf(page_texts)

    up = client.post(
        f"/api/v1/workspaces/{wid}/documents",
        files=[("files", ("unit3_notes.pdf", pdf_bytes, "application/pdf"))],
        headers=headers,
    )
    assert up.status_code == 202
    assert up.json()["uploaded"][0]["status"] == "pending"
    did = up.json()["uploaded"][0]["id"]

    # After BackgroundTasks finishes inside TestClient, GET /documents reflects ready + chunk_count > 0
    docs = client.get(f"/api/v1/workspaces/{wid}/documents", headers=headers).json()
    assert len(docs) == 1
    doc_item = docs[0]
    assert doc_item["id"] == did
    assert doc_item["status"] == "ready"
    assert doc_item["indexing_progress"] == 100
    assert doc_item["is_selected"] is True
    assert doc_item["page_count"] == 2
    assert doc_item["chunk_count"] >= 2
    assert doc_item["indexed_at"] is not None

    pages = db_session.scalars(
        select(DocumentPage)
        .where(DocumentPage.document_id == uuid.UUID(did))
        .order_by(DocumentPage.page_number.asc())
    ).all()
    assert [p.page_number for p in pages] == [1, 2]
    assert all(p.quality_flag == "ok" for p in pages)

    vec_svc = VectorService(test_settings.chroma_root)
    assert vec_svc.collection.metadata["hnsw:space"] == "cosine"
    stored = vec_svc.collection.get(where={"document_id": did}, include=["metadatas"])
    assert len(stored["ids"]) == doc_item["chunk_count"]
    for meta in stored["metadatas"]:
        assert meta["workspace_id"] == wid
        assert meta["document_id"] == did
        assert meta["file_name"] == "unit3_notes.pdf"


def test_sparse_pdf_sets_low_quality_warning_and_stays_selectable(
    client: TestClient,
) -> None:
    headers = _register(client, "ingest_sparse@campus.edu")
    wid = client.post(
        "/api/v1/workspaces",
        json={"name": "DSP", "subject_code": "EC502"},
        headers=headers,
    ).json()["id"]

    # 1 rich page + 2 sparse (<50 chars) pages -> 66% sparse (>30%) => low_quality_warning
    pdf_bytes = _make_multipage_pdf(
        [
            "Discrete Fourier Transform maps finite sequences into frequency-domain coefficients cleanly.",
            "Slide 2",
            "Slide 3",
        ]
    )
    up = client.post(
        f"/api/v1/workspaces/{wid}/documents",
        files=[("files", ("sparse_slides.pdf", pdf_bytes, "application/pdf"))],
        headers=headers,
    )
    assert up.status_code == 202

    docs = client.get(f"/api/v1/workspaces/{wid}/documents", headers=headers).json()
    assert docs[0]["status"] == "low_quality_warning"
    assert docs[0]["is_selected"] is True
    assert docs[0]["indexing_progress"] == 100
