"""Security tests for T6 retrieval service hardening and active-source scoping."""

from __future__ import annotations

import ast
from pathlib import Path
import uuid

import pytest
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import hash_password
from app.db.models import Document, User, Workspace
from app.services.vector_service import VectorService


def _vec(axis: int, dim: int = 8) -> list[float]:
    v = [0.0] * dim
    v[axis] = 1.0
    return v


def test_no_direct_collection_query_bypass_in_app_code() -> None:
    """Enforce Rules.md §3.2: collection.query() exists only inside VectorService.query_workspace."""
    app_dir = Path(__file__).resolve().parents[2] / "app"
    hits: list[str] = []
    for py_file in app_dir.rglob("*.py"):
        tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
        for node in ast.walk(tree):
            if (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Attribute)
                and node.func.attr == "query"
                and isinstance(node.func.value, ast.Attribute)
                and node.func.value.attr == "collection"
            ):
                hits.append(f"{py_file.relative_to(app_dir).as_posix()}:{node.lineno}")
    assert len(hits) == 1
    assert hits[0].startswith("services/vector_service.py:")


def test_vector_service_rejects_missing_workspace_or_no_active_sources(tmp_path: Path) -> None:
    vec_svc = VectorService(persist_dir=tmp_path / "chroma", collection_name="test_t6_guards")

    with pytest.raises(AppError) as ws_err:
        vec_svc.query_workspace("", [uuid.uuid4()], _vec(0))
    assert ws_err.value.code == "WORKSPACE_FORBIDDEN"
    assert ws_err.value.status_code == 403

    with pytest.raises(AppError) as empty_err:
        vec_svc.query_workspace(uuid.uuid4(), [], _vec(0))
    assert empty_err.value.code == "NO_ACTIVE_SOURCES"
    assert empty_err.value.status_code == 400


def test_cross_workspace_document_id_bypass_returns_zero_and_only_ready_selected_eligible(
    tmp_path: Path,
    db_session: Session,
) -> None:
    user = User(
        email="t6_scoping@campus.edu",
        full_name="T6 Tester",
        password_hash=hash_password("Password123!"),
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    ws_a = Workspace(user_id=user.id, name="WS A", subject_code="CS101")
    ws_b = Workspace(user_id=user.id, name="WS B", subject_code="CS102")
    db_session.add_all([ws_a, ws_b])
    db_session.commit()
    db_session.refresh(ws_a)
    db_session.refresh(ws_b)

    doc_ready = Document(
        workspace_id=ws_a.id,
        original_filename="ready.pdf",
        stored_path="/tmp/r.pdf",
        sha256_hash="a" * 64,
        file_size_bytes=100,
        status="ready",
        is_selected=True,
    )
    doc_warn = Document(
        workspace_id=ws_a.id,
        original_filename="warn.pdf",
        stored_path="/tmp/w.pdf",
        sha256_hash="b" * 64,
        file_size_bytes=100,
        status="low_quality_warning",
        is_selected=True,
    )
    doc_unselected = Document(
        workspace_id=ws_a.id,
        original_filename="unselected.pdf",
        stored_path="/tmp/u.pdf",
        sha256_hash="c" * 64,
        file_size_bytes=100,
        status="ready",
        is_selected=False,
    )
    doc_pending = Document(
        workspace_id=ws_a.id,
        original_filename="pending.pdf",
        stored_path="/tmp/p.pdf",
        sha256_hash="d" * 64,
        file_size_bytes=100,
        status="pending",
        is_selected=True,
    )
    doc_b = Document(
        workspace_id=ws_b.id,
        original_filename="b.pdf",
        stored_path="/tmp/b.pdf",
        sha256_hash="e" * 64,
        file_size_bytes=100,
        status="ready",
        is_selected=True,
    )
    db_session.add_all([doc_ready, doc_warn, doc_unselected, doc_pending, doc_b])
    db_session.commit()

    vec_svc = VectorService(persist_dir=tmp_path / "chroma", collection_name="test_t6_active")
    vec_svc.upsert_chunks(
        ids=[
            f"{doc_ready.id}_p1_c0",
            f"{doc_warn.id}_p1_c0",
            f"{doc_unselected.id}_p1_c0",
            f"{doc_pending.id}_p1_c0",
            f"{doc_b.id}_p1_c0",
        ],
        documents=[
            "Ready chunk in workspace A.",
            "Low quality warning chunk in workspace A.",
            "Unselected chunk in workspace A.",
            "Pending chunk in workspace A.",
            "Secret chunk in workspace B.",
        ],
        embeddings=[_vec(0), _vec(1), _vec(2), _vec(3), _vec(4)],
        metadatas=[
            {
                "workspace_id": str(ws_a.id),
                "document_id": str(doc_ready.id),
                "file_name": "ready.pdf",
                "page_number": 1,
                "chunk_id": f"{doc_ready.id}_p1_c0",
                "chunk_index": 0,
                "char_start": 0,
                "char_end": 27,
            },
            {
                "workspace_id": str(ws_a.id),
                "document_id": str(doc_warn.id),
                "file_name": "warn.pdf",
                "page_number": 1,
                "chunk_id": f"{doc_warn.id}_p1_c0",
                "chunk_index": 0,
                "char_start": 0,
                "char_end": 40,
            },
            {
                "workspace_id": str(ws_a.id),
                "document_id": str(doc_unselected.id),
                "file_name": "unselected.pdf",
                "page_number": 1,
                "chunk_id": f"{doc_unselected.id}_p1_c0",
                "chunk_index": 0,
                "char_start": 0,
                "char_end": 32,
            },
            {
                "workspace_id": str(ws_a.id),
                "document_id": str(doc_pending.id),
                "file_name": "pending.pdf",
                "page_number": 1,
                "chunk_id": f"{doc_pending.id}_p1_c0",
                "chunk_index": 0,
                "char_start": 0,
                "char_end": 29,
            },
            {
                "workspace_id": str(ws_b.id),
                "document_id": str(doc_b.id),
                "file_name": "b.pdf",
                "page_number": 1,
                "chunk_id": f"{doc_b.id}_p1_c0",
                "chunk_index": 0,
                "char_start": 0,
                "char_end": 28,
            },
        ],
    )

    # Supplying WS B's doc_id to WS A query MUST yield 0 hits
    bypass_attempt = vec_svc.query_workspace(
        workspace_id=ws_a.id,
        active_document_ids=[doc_b.id],
        query_embedding=_vec(4),
        top_k=5,
    )
    assert bypass_attempt == []

    active_ids, hits = vec_svc.query_workspace_active_docs(db_session, ws_a.id, _vec(0), top_k=5)
    assert set(active_ids) == {doc_ready.id, doc_warn.id}
    returned_doc_ids = {h["document_id"] for h in hits}
    assert str(doc_unselected.id) not in returned_doc_ids
    assert str(doc_pending.id) not in returned_doc_ids
    assert str(doc_b.id) not in returned_doc_ids

    # Deselecting both ready & warn docs triggers NO_ACTIVE_SOURCES
    doc_ready.is_selected = False
    doc_warn.is_selected = False
    db_session.commit()
    with pytest.raises(AppError) as no_src_err:
        vec_svc.query_workspace_active_docs(db_session, ws_a.id, _vec(0), top_k=5)
    assert no_src_err.value.code == "NO_ACTIVE_SOURCES"
    assert no_src_err.value.status_code == 400
