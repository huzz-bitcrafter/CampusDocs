"""C-06 integration tests for persistent study notes, summaries, Markdown export, and index-as-source."""

from __future__ import annotations

from unittest.mock import Mock
from uuid import uuid4

import pytest

from app.core.security import create_access_token
from app.db.models import Document, User, Workspace
from app.services import llm_service
from app.services.embedding_service import get_shared_embedding_service
from app.services.llm_service import GeminiTransportResponse, SlidingWindowRateLimiter
from app.services.notes_service import blocks_to_markdown, markdown_to_blocks


def test_blocks_markdown_round_trip():
    blocks = [
        {"type": "h1", "text": "Linear Algebra"},
        {"type": "h2", "text": "Row Picture"},
        {"type": "toc", "text": ""},
        {"type": "bullet", "text": "Lines intersect"},
        {"type": "todo", "checked": True, "text": "Review lecture 1"},
        {"type": "callout", "text": "Check pivot entries"},
        {"type": "quote", "text": "Ax = b"},
        {"type": "divider", "text": ""},
        {"type": "table", "rows": [["Dim", "Shape"], ["2D", "Line"]]},
        {"type": "accordion", "title": "Proof", "text": "By substitution."},
    ]
    md = blocks_to_markdown(blocks)
    assert "# Linear Algebra" in md
    assert "- [x] Review lecture 1" in md
    assert "| Dim | Shape |" in md
    assert "<details>" in md
    assert "## Contents" in md
    parsed = markdown_to_blocks("# Title\n- [ ] Task\n- Item\n> Quote\n---")
    assert [b["type"] for b in parsed] == ["h1", "todo", "bullet", "quote", "divider"]


@pytest.fixture
def notes_env(client, db_session, test_settings, monkeypatch):
    owner = User(email="c06-owner@campus.edu", full_name="Owner", password_hash="unused")
    other = User(email="c06-other@campus.edu", full_name="Other", password_hash="unused")
    ws = Workspace(owner=owner, name="Algorithms", subject_code="CS401")
    db_session.add_all([ws, other])
    db_session.commit()
    owner_hdr = {"Authorization": f"Bearer {create_access_token(str(owner.id), test_settings)}"}
    other_hdr = {"Authorization": f"Bearer {create_access_token(str(other.id), test_settings)}"}

    stub = Mock()
    limiter = SlidingWindowRateLimiter()
    monkeypatch.setattr(llm_service, "GoogleGenAITransport", lambda key: stub)
    monkeypatch.setattr(llm_service, "get_process_limiter", lambda s: limiter)
    return {"ws": ws, "wid": ws.id, "owner": owner_hdr, "other": other_hdr, "gemini": stub}


def test_notes_crud_markdown_export_index_and_isolation(client, notes_env, db_session):
    base = f"/api/v1/workspaces/{notes_env['wid']}"
    created = client.post(
        f"{base}/notes",
        headers=notes_env["owner"],
        json={
            "title": "Dijkstra Notes",
            "note_kind": "note",
            "blocks_json": [
                {"type": "h2", "text": "Greedy Choice"},
                {"type": "paragraph", "text": "Dijkstra finds shortest paths in non-negative graphs."},
            ],
        },
    )
    assert created.status_code == 201, created.text
    nid = created.json()["id"]
    assert "Greedy Choice" in created.json()["markdown_mirror"]

    # Persistence & owner isolation
    assert len(client.get(f"{base}/notes", headers=notes_env["owner"]).json()) == 1
    assert client.get(f"{base}/notes", headers=notes_env["other"]).status_code == 403
    assert client.get(f"{base}/notes/{nid}", headers=notes_env["other"]).status_code == 403

    # Update persists cleanly
    upd = client.patch(
        f"{base}/notes/{nid}",
        headers=notes_env["owner"],
        json={"title": "Dijkstra Updated", "markdown": "## Core\nUses a min-priority queue."},
    )
    assert upd.status_code == 200
    assert upd.json()["title"] == "Dijkstra Updated"
    assert "min-priority queue" in upd.json()["markdown_mirror"]

    # Markdown export
    exp = client.get(f"{base}/notes/{nid}/export/markdown", headers=notes_env["owner"])
    assert exp.status_code == 200 and "text/markdown" in exp.headers["content-type"]
    assert exp.text.startswith("# Dijkstra Updated")

    # Index as source -> enters retrieval; disable -> leaves retrieval
    idx_on = client.post(f"{base}/notes/{nid}/index-as-source", headers=notes_env["owner"], json={"enabled": True})
    assert idx_on.status_code == 200, idx_on.text
    doc_id = idx_on.json()["indexed_document_id"]
    assert doc_id is not None
    vs = client.app.state.vector_service.collection
    assert len(vs.get(where={"document_id": doc_id})["ids"]) >= 1

    idx_off = client.post(f"{base}/notes/{nid}/index-as-source", headers=notes_env["owner"], json={"enabled": False})
    assert idx_off.status_code == 200 and idx_off.json()["indexed_document_id"] is None
    assert vs.get(where={"document_id": doc_id})["ids"] == []

    # Delete
    assert client.delete(f"{base}/notes/{nid}", headers=notes_env["owner"]).status_code == 204
    assert client.get(f"{base}/notes", headers=notes_env["owner"]).json() == []


def test_summary_generation_versioning_and_ai_disabled(client, notes_env, db_session):
    base = f"/api/v1/workspaces/{notes_env['wid']}"
    ws = notes_env["ws"]
    content = "Merge sort divides the array in half and runs in O(n log n) time."
    doc = Document(
        workspace_id=ws.id,
        original_filename="sorting.pdf",
        stored_path="unused.pdf",
        file_size_bytes=len(content),
        sha256_hash=uuid4().hex,
        status="ready",
        is_selected=True,
        page_count=1,
        chunk_count=1,
    )
    db_session.add(doc)
    db_session.commit()
    emb = get_shared_embedding_service("all-MiniLM-L6-v2").embed_texts([content])
    client.app.state.vector_service.upsert_chunks(
        ids=[f"{doc.id}_p1_c0"],
        documents=[content],
        embeddings=emb,
        metadatas=[{
            "workspace_id": str(ws.id),
            "document_id": str(doc.id),
            "file_name": "sorting.pdf",
            "page_number": 1,
            "chunk_id": f"{doc.id}_p1_c0",
            "chunk_index": 0,
            "char_start": 0,
            "char_end": len(content),
        }],
    )

    notes_env["gemini"].return_value = GeminiTransportResponse(
        "## Key Takeaways\nMerge sort runs in O(n log n) time [1].", 20, 12
    )
    v1 = client.post(
        f"{base}/summaries/generate",
        headers=notes_env["owner"],
        json={"length_preset": "brief", "focus": "complexity"},
    )
    assert v1.status_code == 201, v1.text
    b1 = v1.json()
    assert b1["note_kind"] == "summary" and b1["version_number"] == 1
    assert len(b1["citations_json"]) == 1

    # Second version in same group
    v2 = client.post(
        f"{base}/summaries/generate",
        headers=notes_env["owner"],
        json={"length_preset": "detailed", "version_group_id": b1["version_group_id"]},
    )
    assert v2.status_code == 201 and v2.json()["version_number"] == 2

    # AI disabled blocks generation
    client.patch(base, headers=notes_env["owner"], json={"ai_enabled": False}).raise_for_status()
    assert client.post(
        f"{base}/summaries/generate", headers=notes_env["owner"], json={"length_preset": "brief"}
    ).json()["error"]["code"] == "AI_DISABLED"
