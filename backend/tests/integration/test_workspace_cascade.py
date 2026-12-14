"""Integration tests for T3: all 8 icon keys, full customization, cover magic check, and cascade delete."""

from __future__ import annotations

from pathlib import Path
from typing import get_args
import uuid

from fastapi.testclient import TestClient
import pymupdf
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import Conversation, Document, DocumentPage, MediaArtifact, Message, Workspace
from app.schemas.workspace import FeaturedCoverVariant, WorkspaceIconKey
from app.services.vector_service import VectorService

TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00"
    b"\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _sample_pdf(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    raw = doc.tobytes()
    doc.close()
    return raw


def test_workspace_all_icons_customization_and_full_cascade_delete(
    client: TestClient,
    db_session: Session,
    test_settings: Settings,
) -> None:
    email = f"t3_ws_{uuid.uuid4().hex[:8]}@campus.edu"
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "T3 Student", "password": "Password123!"},
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # 1. Create a workspace with each of the 8 WorkspaceIconKey styles
    icon_keys = list(get_args(WorkspaceIconKey))
    assert len(icon_keys) == 8
    created_ids: list[str] = []
    for idx, icon in enumerate(icon_keys):
        res = client.post(
            "/api/v1/workspaces",
            json={
                "name": f"Subject {idx} ({icon})",
                "subject_code": f"CS{300 + idx}",
                "description": "Icon check workspace",
                "icon": icon,
            },
            headers=headers,
        )
        assert res.status_code == 201
        body = res.json()
        assert body["icon"] == icon
        assert body["doc_count"] == 0
        assert body["max_docs"] == 50
        created_ids.append(body["id"])

    target_wid = created_ids[0]
    linked_wid = created_ids[1]

    # 2. Rename & apply all customization fields + featured + archived + cover_variant + linked_workspace_id
    for variant in get_args(FeaturedCoverVariant):
        var_patch = client.patch(
            f"/api/v1/workspaces/{linked_wid}",
            json={"cover_variant": variant},
            headers=headers,
        )
        assert var_patch.status_code == 200
        assert var_patch.json()["cover_variant"] == variant

    custom_patch = client.patch(
        f"/api/v1/workspaces/{target_wid}",
        json={
            "name": "Renamed Computer Networks",
            "is_featured": True,
            "is_archived": True,
            "publisher": "IEEE Xplore",
            "cover_variant": "networks",
            "linked_workspace_id": linked_wid,
            "use_custom_summary": True,
            "custom_summary": "Unit 1-4 OSI & TCP congestion control focus.",
        },
        headers=headers,
    )
    assert custom_patch.status_code == 200
    cp = custom_patch.json()
    assert cp["name"] == "Renamed Computer Networks"
    assert cp["is_featured"] is True
    assert cp["is_archived"] is True
    assert cp["publisher"] == "IEEE Xplore"
    assert cp["cover_variant"] == "networks"
    assert cp["linked_workspace_id"] == linked_wid
    assert cp["use_custom_summary"] is True
    assert cp["custom_summary"] == "Unit 1-4 OSI & TCP congestion control focus."

    # 3. Cover upload: fake magic bytes rejected cleanly, real PNG stored & streamed
    bad_cover = client.post(
        f"/api/v1/workspaces/{target_wid}/cover",
        files={"file": ("spoof.png", b"NOT_PNG_BYTES", "image/png")},
        headers=headers,
    )
    assert bad_cover.status_code == 400
    assert bad_cover.json()["error"]["code"] == "UNSUPPORTED_FILE_TYPE"

    good_cover = client.post(
        f"/api/v1/workspaces/{target_wid}/cover",
        files={"file": ("valid.png", TINY_PNG, "image/png")},
        headers=headers,
    )
    assert good_cover.status_code == 200

    # 4. Seed doc -> indexed vectors + conversation + messages -> verify counts before delete
    pdf_raw = _sample_pdf("OSPF uses Dijkstra shortest-path first routing inside autonomous systems.")
    up = client.post(
        f"/api/v1/workspaces/{target_wid}/documents",
        files=[("files", ("ospf_notes.pdf", pdf_raw, "application/pdf"))],
        headers=headers,
    )
    assert up.status_code == 202

    conv = client.post(
        f"/api/v1/workspaces/{target_wid}/conversations",
        json={"title": "Cascade Test Thread"},
        headers=headers,
    )
    assert conv.status_code == 201
    cid = uuid.UUID(conv.json()["id"])

    # Trigger OOS query cleanly via NO_ACTIVE_SOURCES bypass? Keep doc selected and insert a message row directly
    db_session.add_all(
        [
            Message(
                conversation_id=cid,
                role="user",
                input_mode="text",
                content="Test question",
                citations_json=[],
                insufficient_evidence=False,
                cached=False,
            ),
            Message(
                conversation_id=cid,
                role="assistant",
                input_mode="text",
                content="Not covered in your selected workspace PDFs.",
                citations_json=[],
                insufficient_evidence=True,
                cached=False,
            ),
        ]
    )
    db_session.commit()

    ws_uuid = uuid.UUID(target_wid)
    listed = client.get("/api/v1/workspaces", headers=headers).json()
    target_listing = next(w for w in listed if w["id"] == target_wid)
    assert target_listing["doc_count"] == 1
    assert target_listing["max_docs"] == 50

    vec_svc = VectorService(test_settings.chroma_root)
    before_counts = {
        "workspaces": int(db_session.scalar(select(func.count(Workspace.id)).where(Workspace.id == ws_uuid)) or 0),
        "documents": int(db_session.scalar(select(func.count(Document.id)).where(Document.workspace_id == ws_uuid)) or 0),
        "document_pages": int(
            db_session.scalar(
                select(func.count(DocumentPage.id)).join(Document).where(Document.workspace_id == ws_uuid)
            )
            or 0
        ),
        "conversations": int(db_session.scalar(select(func.count(Conversation.id)).where(Conversation.workspace_id == ws_uuid)) or 0),
        "messages": int(db_session.scalar(select(func.count(Message.id)).where(Message.conversation_id == cid)) or 0),
        "chroma_vectors": len(vec_svc.collection.get(where={"workspace_id": target_wid})["ids"]),
        "media_files": len(list((Path(test_settings.storage_root) / "media" / target_wid).glob("*"))),
        "upload_files": len(list((Path(test_settings.storage_root) / "uploads" / target_wid).glob("*"))),
    }
    assert all(v > 0 for v in before_counts.values()), before_counts

    # 5. Delete workspace and assert complete cascade cleanup
    del_res = client.delete(f"/api/v1/workspaces/{target_wid}", headers=headers)
    assert del_res.status_code == 204
    db_session.expire_all()

    after_counts = {
        "workspaces": int(db_session.scalar(select(func.count(Workspace.id)).where(Workspace.id == ws_uuid)) or 0),
        "documents": int(db_session.scalar(select(func.count(Document.id)).where(Document.workspace_id == ws_uuid)) or 0),
        "document_pages": int(
            db_session.scalar(
                select(func.count(DocumentPage.id)).join(Document).where(Document.workspace_id == ws_uuid)
            )
            or 0
        ),
        "conversations": int(db_session.scalar(select(func.count(Conversation.id)).where(Conversation.workspace_id == ws_uuid)) or 0),
        "messages": int(db_session.scalar(select(func.count(Message.id)).where(Message.conversation_id == cid)) or 0),
        "media_artifacts": int(db_session.scalar(select(func.count(MediaArtifact.id)).where(MediaArtifact.workspace_id == ws_uuid)) or 0),
        "chroma_vectors": len(vec_svc.collection.get(where={"workspace_id": target_wid})["ids"]),
        "media_dir_exists": int((Path(test_settings.storage_root) / "media" / target_wid).exists()),
        "uploads_dir_exists": int((Path(test_settings.storage_root) / "uploads" / target_wid).exists()),
    }
    assert all(v == 0 for v in after_counts.values()), after_counts
