"""Integration tests for auth, workspace CRUD, cover customization, and PDF routes."""

from __future__ import annotations

import pymupdf
from fastapi.testclient import TestClient

TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00"
    b"\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _auth_header(client: TestClient, email: str, name: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": name, "password": "password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _sample_pdf_bytes(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    raw = doc.tobytes()
    doc.close()
    return raw


def test_workspace_cover_media_and_document_flow(client: TestClient) -> None:
    assert client.get("/api/v1/workspaces").status_code == 401

    headers_a = _auth_header(client, "student_a@campus.edu", "Student A")
    headers_b = _auth_header(client, "student_b@campus.edu", "Student B")

    # Create workspace
    ws_res = client.post(
        "/api/v1/workspaces",
        json={"name": "Computer Networks", "subject_code": "EC701", "description": "Unit 1-5"},
        headers=headers_a,
    )
    assert ws_res.status_code == 201
    wid = ws_res.json()["id"]

    # Cross-user access must return 403 WORKSPACE_FORBIDDEN
    forbidden = client.get(f"/api/v1/workspaces/{wid}/documents", headers=headers_b)
    assert forbidden.status_code == 403
    assert forbidden.json()["error"]["code"] == "WORKSPACE_FORBIDDEN"

    # Upload cover image + verify media endpoints
    cov_res = client.post(
        f"/api/v1/workspaces/{wid}/cover",
        files={"file": ("cover.png", TINY_PNG, "image/png")},
        headers=headers_a,
    )
    assert cov_res.status_code == 200
    assert cov_res.json()["cover_image_url"] == f"/api/v1/workspaces/{wid}/media?asset=cover"

    # GET /media (no query) must return MediaArtifact[] array matching frontend client.ts
    media_list = client.get(f"/api/v1/workspaces/{wid}/media", headers=headers_a)
    assert media_list.status_code == 200
    assert media_list.json() == []

    # GET /media?asset=cover streams authenticated cover bytes
    cover_stream = client.get(f"/api/v1/workspaces/{wid}/media?asset=cover", headers=headers_a)
    assert cover_stream.status_code == 200
    assert cover_stream.headers["content-type"].startswith("image/png")

    # PATCH custom pinned summary
    patch_ws = client.patch(
        f"/api/v1/workspaces/{wid}",
        json={"use_custom_summary": True, "custom_summary": "TCP/UDP and OSI revision scope."},
        headers=headers_a,
    )
    assert patch_ws.status_code == 200
    assert patch_ws.json()["use_custom_summary"] is True

    # Upload 1 valid PDF + 1 invalid non-PDF in same request
    valid_pdf = _sample_pdf_bytes("TCP provides reliable byte-stream delivery using a 3-way handshake.")
    up_res = client.post(
        f"/api/v1/workspaces/{wid}/documents",
        files=[
            ("files", ("unit3_tcp.pdf", valid_pdf, "application/pdf")),
            ("files", ("notes.txt", b"plain text", "text/plain")),
        ],
        headers=headers_a,
    )
    assert up_res.status_code == 202
    up_body = up_res.json()
    assert len(up_body["uploaded"]) == 1
    assert len(up_body["rejected"]) == 1
    assert up_body["rejected"][0]["error_code"] == "UNSUPPORTED_FILE_TYPE"

    did = up_body["uploaded"][0]["id"]
    assert up_body["uploaded"][0]["status"] == "pending"

    page_res = client.get(f"/api/v1/workspaces/{wid}/documents/{did}/pages/1", headers=headers_a)
    assert page_res.status_code == 200
    assert "3-way handshake" in page_res.json()["cleaned_text"]

    # Delete document cleanly
    del_res = client.delete(f"/api/v1/workspaces/{wid}/documents/{did}", headers=headers_a)
    assert del_res.status_code == 204
    assert client.get(f"/api/v1/workspaces/{wid}/documents", headers=headers_a).json() == []
