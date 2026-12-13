"""Integration tests for T1 PDF upload validation, pending persistence, and structured rejections."""

from __future__ import annotations

import hashlib
from pathlib import Path
import uuid

import pymupdf
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import Document


def _register_and_auth(client: TestClient, email: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "Test Student", "password": "Password123!"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _make_pdf_bytes(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    raw = doc.tobytes()
    doc.close()
    return raw


def test_mixed_batch_upload_returns_pending_and_structured_rejections(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
) -> None:
    headers = _register_and_auth(client, "upload_batch@campus.edu")
    other_headers = _register_and_auth(client, "other_user@campus.edu")

    ws_res = client.post(
        "/api/v1/workspaces",
        json={"name": "Operating Systems", "subject_code": "CS306", "description": "Kernel notes"},
        headers=headers,
    )
    assert ws_res.status_code == 201
    wid = ws_res.json()["id"]

    # Auth and ownership gates
    assert (
        client.post(
            f"/api/v1/workspaces/{wid}/documents",
            files=[("files", ("lec1.pdf", _make_pdf_bytes("hello"), "application/pdf"))],
        ).status_code
        == 401
    )
    assert (
        client.post(
            f"/api/v1/workspaces/{wid}/documents",
            files=[("files", ("lec1.pdf", _make_pdf_bytes("hello"), "application/pdf"))],
            headers=other_headers,
        ).status_code
        == 403
    )

    valid_pdf = _make_pdf_bytes("Virtual memory uses page tables and TLBs.")
    oversized_pdf = b"%PDF-1.4\n" + (b"X" * test_settings.MAX_PDF_BYTES)

    res = client.post(
        f"/api/v1/workspaces/{wid}/documents",
        files=[
            ("files", ("../../lectures/unit1.pdf", valid_pdf, "application/pdf")),
            ("files", ("bad_ext.txt", b"%PDF-1.4", "application/pdf")),
            ("files", ("bad_mime.pdf", valid_pdf, "text/plain")),
            ("files", ("bad_magic.pdf", b"NOT_A_PDF", "application/pdf")),
            ("files", ("zero.pdf", b"", "application/pdf")),
            ("files", ("huge.pdf", oversized_pdf, "application/pdf")),
        ],
        headers=headers,
    )
    assert res.status_code == 202
    body = res.json()

    assert len(body["uploaded"]) == 1
    up = body["uploaded"][0]
    assert up["status"] == "pending"
    assert up["indexing_progress"] == 0
    assert up["original_filename"] == "unit1.pdf"
    assert up["file_size_bytes"] == len(valid_pdf)

    db_doc = db_session.get(Document, uuid.UUID(up["id"]))
    assert db_doc is not None
    assert db_doc.sha256_hash == hashlib.sha256(valid_pdf).hexdigest()
    stored = Path(db_doc.stored_path)
    assert stored.exists()
    assert stored.name == f"{db_doc.id}.pdf"
    assert stored.parent.name == wid

    rejected_codes = {item["filename"]: item["error_code"] for item in body["rejected"]}
    assert rejected_codes == {
        "bad_ext.txt": "UNSUPPORTED_FILE_TYPE",
        "bad_mime.pdf": "UNSUPPORTED_FILE_TYPE",
        "bad_magic.pdf": "UNSUPPORTED_FILE_TYPE",
        "zero.pdf": "PDF_EMPTY",
        "huge.pdf": "FILE_TOO_LARGE",
    }


def test_upload_enforces_50_doc_workspace_limit(
    client: TestClient,
    db_session: Session,
) -> None:
    headers = _register_and_auth(client, "limit50@campus.edu")
    ws_res = client.post(
        "/api/v1/workspaces",
        json={"name": "DBMS", "subject_code": "CS304"},
        headers=headers,
    )
    assert ws_res.status_code == 201
    wid = uuid.UUID(ws_res.json()["id"])

    # Seed 50 document rows directly to exercise the < 50 limit cleanly
    for idx in range(50):
        db_session.add(
            Document(
                id=uuid.uuid4(),
                workspace_id=wid,
                original_filename=f"doc_{idx}.pdf",
                stored_path=f"/tmp/doc_{idx}.pdf",
                sha256_hash="0" * 64,
                file_size_bytes=128,
                status="ready",
            )
        )
    db_session.commit()

    res = client.post(
        f"/api/v1/workspaces/{wid}/documents",
        files=[("files", ("doc_51.pdf", _make_pdf_bytes("Overflow PDF"), "application/pdf"))],
        headers=headers,
    )
    assert res.status_code == 202
    body = res.json()
    assert body["uploaded"] == []
    assert len(body["rejected"]) == 1
    assert body["rejected"][0]["filename"] == "doc_51.pdf"
    assert body["rejected"][0]["error_code"] == "WORKSPACE_LIMIT_REACHED"
