"""Security & negative-fixture ingestion tests (PDF_ENCRYPTED, PDF_SCANNED_NO_TEXT, PDF_EMPTY)."""

from __future__ import annotations

import pymupdf
from fastapi.testclient import TestClient


def _register(client: TestClient, email: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "Security Tester", "password": "Password123!"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _encrypted_pdf_bytes() -> bytes:
    src = pymupdf.open()
    page = src.new_page()
    page.insert_text((72, 72), "Protected syllabus rules.")
    raw = src.tobytes(
        encryption=pymupdf.PDF_ENCRYPT_AES_256,
        user_pw="student",
        owner_pw="faculty",
    )
    src.close()
    return raw


def _scanned_image_only_pdf_bytes() -> bytes:
    src = pymupdf.open()
    p = src.new_page()
    p.insert_text((72, 72), "Scanned lecture notes rendered only as raster image.")
    pix = p.get_pixmap(dpi=100)
    src.close()

    scan = pymupdf.open()
    sp = scan.new_page(width=pix.width, height=pix.height)
    sp.insert_image(sp.rect, stream=pix.tobytes("png"))
    raw = scan.tobytes()
    scan.close()
    return raw


def _blank_pdf_bytes() -> bytes:
    doc = pymupdf.open()
    doc.new_page()
    raw = doc.tobytes()
    doc.close()
    return raw


def test_encrypted_scanned_and_blank_pdfs_transition_to_failed_with_canonical_codes(
    client: TestClient,
) -> None:
    headers = _register(client, "neg_fixtures@campus.edu")
    wid = client.post(
        "/api/v1/workspaces",
        json={"name": "Negative Fixtures", "subject_code": "SEC101"},
        headers=headers,
    ).json()["id"]

    res = client.post(
        f"/api/v1/workspaces/{wid}/documents",
        files=[
            ("files", ("locked.pdf", _encrypted_pdf_bytes(), "application/pdf")),
            ("files", ("scanned.pdf", _scanned_image_only_pdf_bytes(), "application/pdf")),
            ("files", ("blank.pdf", _blank_pdf_bytes(), "application/pdf")),
        ],
        headers=headers,
    )
    assert res.status_code == 202
    assert len(res.json()["uploaded"]) == 3

    docs = client.get(f"/api/v1/workspaces/{wid}/documents", headers=headers).json()
    by_name = {d["original_filename"]: d for d in docs}

    assert by_name["locked.pdf"]["status"] == "failed"
    assert by_name["locked.pdf"]["error_code"] == "PDF_ENCRYPTED"
    assert by_name["locked.pdf"]["is_selected"] is False

    assert by_name["scanned.pdf"]["status"] == "failed"
    assert by_name["scanned.pdf"]["error_code"] == "PDF_SCANNED_NO_TEXT"
    assert by_name["scanned.pdf"]["is_selected"] is False

    assert by_name["blank.pdf"]["status"] == "failed"
    assert by_name["blank.pdf"]["error_code"] == "PDF_EMPTY"
    assert by_name["blank.pdf"]["is_selected"] is False
