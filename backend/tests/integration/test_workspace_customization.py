"""Integration and 403 isolation tests for T4 workspace customization, cover, and media streaming."""

from __future__ import annotations

from pathlib import Path

import pymupdf
from fastapi.testclient import TestClient

from app.core.config import Settings

TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00"
    b"\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _register(client: TestClient, email: str) -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": email.split("@")[0], "password": "Password123!"},
    )
    assert res.status_code == 201
    token = res.json()["access_token"]
    return token, {"Authorization": f"Bearer {token}"}


def _sample_pdf() -> bytes:
    doc = pymupdf.open()
    p = doc.new_page()
    p.insert_text((72, 72), "Relational Algebra and BCNF Decomposition rules.")
    raw = doc.tobytes()
    doc.close()
    return raw


def test_workspace_customization_cover_media_and_doc_count(
    client: TestClient,
    test_settings: Settings,
) -> None:
    token_a, headers_a = _register(client, "ws_custom_a@campus.edu")
    token_b, headers_b = _register(client, "ws_custom_b@campus.edu")

    created = client.post(
        "/api/v1/workspaces",
        json={
            "name": "Database Management Systems",
            "subject_code": "CS304",
            "description": "ER modeling, normalization, transactions",
            "icon": "matrix",
        },
        headers=headers_a,
    )
    assert created.status_code == 201
    ws = created.json()
    wid = ws["id"]
    assert ws["icon"] == "matrix"
    assert ws["doc_count"] == 0
    assert ws["max_docs"] == 50

    # PATCH full customization fields (Contract Item 7)
    patched = client.patch(
        f"/api/v1/workspaces/{wid}",
        json={
            "name": "DBMS Honours",
            "icon": "circuit",
            "is_featured": True,
            "is_archived": False,
            "publisher": "Dept of CSE",
            "cover_variant": "dbms",
            "linked_workspace_id": "ws-ref-1",
            "use_custom_summary": True,
            "custom_summary": "Focus on BCNF, 3NF, and conflict serializability.",
        },
        headers=headers_a,
    )
    assert patched.status_code == 200
    p_body = patched.json()
    assert p_body["name"] == "DBMS Honours"
    assert p_body["icon"] == "circuit"
    assert p_body["is_featured"] is True
    assert p_body["publisher"] == "Dept of CSE"
    assert p_body["cover_variant"] == "dbms"
    assert p_body["linked_workspace_id"] == "ws-ref-1"
    assert p_body["use_custom_summary"] is True

    # Upload cover image + verify storage under data/media/{wid}/ + ?access_token= stream
    bad_cover = client.post(
        f"/api/v1/workspaces/{wid}/cover",
        files={"file": ("cover.gif", b"GIF89a\x01\x00", "image/gif")},
        headers=headers_a,
    )
    assert bad_cover.status_code == 400
    assert bad_cover.json()["error"]["code"] == "UNSUPPORTED_FILE_TYPE"

    cov_res = client.post(
        f"/api/v1/workspaces/{wid}/cover",
        files={"file": ("cover.png", TINY_PNG, "image/png")},
        headers=headers_a,
    )
    assert cov_res.status_code == 200
    assert cov_res.json()["cover_image_url"] == f"/api/v1/workspaces/{wid}/media?asset=cover"
    media_files = list((Path(test_settings.storage_root) / "media" / wid).glob("cover_*"))
    assert len(media_files) == 1

    # Stream cover via Bearer AND ?access_token=
    assert (
        client.get(
            f"/api/v1/workspaces/{wid}/media?asset=cover",
            headers=headers_a,
        ).status_code
        == 200
    )
    token_stream = client.get(
        f"/api/v1/workspaces/{wid}/media?asset=cover&access_token={token_a}"
    )
    assert token_stream.status_code == 200
    assert token_stream.headers["content-type"].startswith("image/png")

    # Upload 1 document and verify doc_count on GET /workspaces
    client.post(
        f"/api/v1/workspaces/{wid}/documents",
        files=[("files", ("bcnf.pdf", _sample_pdf(), "application/pdf"))],
        headers=headers_a,
    )
    ws_list = client.get("/api/v1/workspaces", headers=headers_a).json()
    assert len(ws_list) == 1
    assert ws_list[0]["doc_count"] == 1
    assert ws_list[0]["max_docs"] == 50
    assert ws_list[0]["cover_image_url"] == f"/api/v1/workspaces/{wid}/media?asset=cover"

    # Cross-user 403 isolation across all customization & media routes
    assert client.patch(f"/api/v1/workspaces/{wid}", json={"name": "Hacked"}, headers=headers_b).status_code == 403
    assert client.post(
        f"/api/v1/workspaces/{wid}/cover",
        files={"file": ("cover.png", TINY_PNG, "image/png")},
        headers=headers_b,
    ).status_code == 403
    assert client.get(f"/api/v1/workspaces/{wid}/media", headers=headers_b).status_code == 403
    assert (
        client.get(
            f"/api/v1/workspaces/{wid}/media?asset=cover&access_token={token_b}"
        ).status_code
        == 403
    )
    assert client.delete(f"/api/v1/workspaces/{wid}", headers=headers_b).status_code == 403

    # Removing cover via PATCH cover_image_url=None cleans disk and returns 404 on ?asset=cover
    cleared = client.patch(
        f"/api/v1/workspaces/{wid}",
        json={"cover_image_url": None},
        headers=headers_a,
    )
    assert cleared.status_code == 200
    assert cleared.json()["cover_image_url"] is None
    assert (
        client.get(f"/api/v1/workspaces/{wid}/media?asset=cover", headers=headers_a).status_code
        == 404
    )

    # Default icon rotation & cover URL access_token stripping on PATCH
    second_ws = client.post(
        "/api/v1/workspaces",
        json={"name": "Operating Systems", "subject_code": "CS306", "description": "Kernel & memory"},
        headers=headers_a,
    )
    assert second_ws.status_code == 201
    assert second_ws.json()["icon"] == "satellite"

    wid2 = second_ws.json()["id"]
    hydrated_url = f"http://localhost:8000/api/v1/workspaces/{wid2}/media?asset=cover&access_token={token_a}"
    normalized_patch = client.patch(
        f"/api/v1/workspaces/{wid2}",
        json={"cover_image_url": hydrated_url},
        headers=headers_a,
    )
    assert normalized_patch.status_code == 200
    assert normalized_patch.json()["cover_image_url"] == f"/api/v1/workspaces/{wid2}/media?asset=cover"
