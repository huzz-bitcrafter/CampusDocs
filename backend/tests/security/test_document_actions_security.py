"""Security and integration tests for T3 document actions (toggle, pages, ?access_token= file stream, atomic delete)."""

from __future__ import annotations

from pathlib import Path
import uuid

import pymupdf
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import Document, DocumentPage
from app.services.vector_service import VectorService


def _register_token(client: TestClient, email: str) -> str:
    res = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": email.split("@")[0], "password": "Password123!"},
    )
    assert res.status_code == 201
    return res.json()["access_token"]


def _make_pdf(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    raw = doc.tobytes()
    doc.close()
    return raw


def _make_encrypted_pdf() -> bytes:
    src = pymupdf.open()
    p = src.new_page()
    p.insert_text((72, 72), "Encrypted secret notes")
    raw = src.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256, user_pw="u", owner_pw="o")
    src.close()
    return raw


def test_document_actions_isolation_streaming_and_atomic_delete(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
) -> None:
    token_a = _register_token(client, "doc_owner_a@campus.edu")
    token_b = _register_token(client, "doc_intruder_b@campus.edu")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    ws_a1 = client.post(
        "/api/v1/workspaces",
        json={"name": "Networks", "subject_code": "EC701"},
        headers=headers_a,
    ).json()["id"]
    ws_a2 = client.post(
        "/api/v1/workspaces",
        json={"name": "DBMS", "subject_code": "CS304"},
        headers=headers_a,
    ).json()["id"]

    up = client.post(
        f"/api/v1/workspaces/{ws_a1}/documents",
        files=[
            (
                "files",
                (
                    "tcp_notes.pdf",
                    _make_pdf(
                        "TCP Congestion Control\n\nSlow start doubles cwnd every round-trip time until threshold."
                    ),
                    "application/pdf",
                ),
            ),
            ("files", ("locked.pdf", _make_encrypted_pdf(), "application/pdf")),
        ],
        headers=headers_a,
    )
    assert up.status_code == 202

    docs = client.get(f"/api/v1/workspaces/{ws_a1}/documents", headers=headers_a).json()
    by_name = {d["original_filename"]: d for d in docs}
    did_ready = by_name["tcp_notes.pdf"]["id"]
    did_failed = by_name["locked.pdf"]["id"]

    # 1. Selection toggle: eligible only for ready/low_quality_warning
    toggled = client.patch(
        f"/api/v1/workspaces/{ws_a1}/documents/{did_ready}",
        json={"is_selected": False},
        headers=headers_a,
    )
    assert toggled.status_code == 200
    assert toggled.json()["is_selected"] is False

    failed_toggle = client.patch(
        f"/api/v1/workspaces/{ws_a1}/documents/{did_failed}",
        json={"is_selected": True},
        headers=headers_a,
    )
    assert failed_toggle.status_code == 400
    assert failed_toggle.json()["error"]["code"] == "DOCUMENT_NOT_READY"

    # 2. Rich DocumentPageContent shape
    page_res = client.get(
        f"/api/v1/workspaces/{ws_a1}/documents/{did_ready}/pages/1",
        headers=headers_a,
    )
    assert page_res.status_code == 200
    page_body = page_res.json()
    assert set(page_body.keys()) == {
        "document_id",
        "file_name",
        "page_number",
        "total_pages",
        "section_title",
        "course_header",
        "quality_flag",
        "cleaned_text",
        "paragraphs",
    }
    assert page_body["section_title"] == "TCP Congestion Control"
    assert page_body["quality_flag"] == "ok"
    assert len(page_body["paragraphs"]) >= 1

    # 3. Private PDF streaming with Bearer header OR ?access_token=
    assert client.get(f"/api/v1/workspaces/{ws_a1}/documents/{did_ready}/file").status_code == 401
    assert (
        client.get(
            f"/api/v1/workspaces/{ws_a1}/documents/{did_ready}/file?access_token=bad.jwt.token"
        ).status_code
        == 401
    )

    stream_bearer = client.get(
        f"/api/v1/workspaces/{ws_a1}/documents/{did_ready}/file",
        headers=headers_a,
    )
    assert stream_bearer.status_code == 200
    assert stream_bearer.headers["content-type"].startswith("application/pdf")
    assert stream_bearer.content.startswith(b"%PDF-")

    stream_query = client.get(
        f"/api/v1/workspaces/{ws_a1}/documents/{did_ready}/file?access_token={token_a}"
    )
    assert stream_query.status_code == 200
    assert stream_query.headers["content-type"].startswith("application/pdf")
    assert stream_query.content.startswith(b"%PDF-")

    # 4. Cross-user 403 and wrong-workspace 404 isolation
    for method, url, kwargs in [
        ("PATCH", f"/api/v1/workspaces/{ws_a1}/documents/{did_ready}", {"json": {"is_selected": True}}),
        ("GET", f"/api/v1/workspaces/{ws_a1}/documents/{did_ready}/pages/1", {}),
        ("GET", f"/api/v1/workspaces/{ws_a1}/documents/{did_ready}/file", {}),
        ("DELETE", f"/api/v1/workspaces/{ws_a1}/documents/{did_ready}", {}),
    ]:
        r_cross = client.request(method, url, headers=headers_b, **kwargs)
        assert r_cross.status_code == 403
        assert r_cross.json()["error"]["code"] == "WORKSPACE_FORBIDDEN"

    assert (
        client.get(
            f"/api/v1/workspaces/{ws_a1}/documents/{did_ready}/file?access_token={token_b}"
        ).status_code
        == 403
    )

    for method, url, kwargs in [
        ("PATCH", f"/api/v1/workspaces/{ws_a2}/documents/{did_ready}", {"json": {"is_selected": True}}),
        ("GET", f"/api/v1/workspaces/{ws_a2}/documents/{did_ready}/pages/1", {}),
        ("GET", f"/api/v1/workspaces/{ws_a2}/documents/{did_ready}/file", {}),
        ("DELETE", f"/api/v1/workspaces/{ws_a2}/documents/{did_ready}", {}),
    ]:
        r_wrong_ws = client.request(method, url, headers=headers_a, **kwargs)
        assert r_wrong_ws.status_code == 404

    # 5. Atomic deletion: removes DB rows + disk file + 0 residual ChromaDB vectors
    db_doc = db_session.get(Document, uuid.UUID(did_ready))
    assert db_doc is not None
    stored_path = Path(db_doc.stored_path)
    assert stored_path.exists()

    vec_svc = VectorService(test_settings.chroma_root)
    assert len(vec_svc.collection.get(where={"document_id": did_ready})["ids"]) > 0

    del_res = client.delete(
        f"/api/v1/workspaces/{ws_a1}/documents/{did_ready}",
        headers=headers_a,
    )
    assert del_res.status_code == 204
    db_session.expire_all()
    assert db_session.get(Document, uuid.UUID(did_ready)) is None
    assert (
        db_session.scalars(
            select(DocumentPage).where(DocumentPage.document_id == uuid.UUID(did_ready))
        ).all()
        == []
    )
    assert not stored_path.exists()
    assert vec_svc.collection.get(where={"document_id": did_ready})["ids"] == []
