"""POC-5 Security & Isolation Tests: VectorService ChromaDB workspace boundary enforcement."""

from __future__ import annotations

import uuid
from pathlib import Path

from app.services.vector_service import VectorService


def _basis_vec(axis: int, dim: int = 8) -> list[float]:
    v = [0.0] * dim
    v[axis] = 1.0
    return v


def test_poc5_workspace_isolation_and_deletion_cleanup(tmp_path: Path) -> None:
    """Prove unfiltered queries leak across workspaces while VectorService enforces 0 leaks."""
    vec_svc = VectorService(persist_dir=tmp_path / "chroma", collection_name="test_poc5_chunks")

    ws_a = str(uuid.uuid4())
    ws_b = str(uuid.uuid4())
    doc_a1 = str(uuid.uuid4())
    doc_a2 = str(uuid.uuid4())
    doc_b1 = str(uuid.uuid4())

    vec_svc.upsert_chunks(
        ids=[f"{doc_a1}_p1_c0", f"{doc_a2}_p2_c0", f"{doc_b1}_p1_c0"],
        documents=[
            "TCP slow start doubles congestion window cwnd each RTT.",
            "UDP is connectionless and adds minimal 8-byte header overhead.",
            "B+ Tree internal nodes store search keys and child page pointers.",
        ],
        embeddings=[_basis_vec(0), _basis_vec(1), _basis_vec(2)],
        metadatas=[
            {
                "workspace_id": ws_a,
                "document_id": doc_a1,
                "file_name": "Unit3_TCP.pdf",
                "page_number": 1,
                "chunk_id": f"{doc_a1}_p1_c0",
                "chunk_index": 0,
                "char_start": 0,
                "char_end": 55,
            },
            {
                "workspace_id": ws_a,
                "document_id": doc_a2,
                "file_name": "Unit3_UDP.pdf",
                "page_number": 2,
                "chunk_id": f"{doc_a2}_p2_c0",
                "chunk_index": 0,
                "char_start": 0,
                "char_end": 62,
            },
            {
                "workspace_id": ws_b,
                "document_id": doc_b1,
                "file_name": "DBMS_BPlus.pdf",
                "page_number": 1,
                "chunk_id": f"{doc_b1}_p1_c0",
                "chunk_index": 0,
                "char_start": 0,
                "char_end": 64,
            },
        ],
    )

    # 1. Prove unfiltered ChromaDB query targeting Workspace B's vector WOULD leak into results
    unfiltered = vec_svc.collection.query(
        query_embeddings=[_basis_vec(2)],
        n_results=2,
        include=["metadatas"],
    )
    unfiltered_ws = [m["workspace_id"] for m in (unfiltered.get("metadatas") or [[]])[0]]
    assert ws_b in unfiltered_ws

    # 2. VectorService.query_workspace MUST return 0 chunks from Workspace B when querying Workspace A
    scoped_hits = vec_svc.query_workspace(
        workspace_id=ws_a,
        active_document_ids=[doc_a1, doc_a2],
        query_embedding=_basis_vec(2),
        top_k=5,
    )
    assert all(h["workspace_id"] == ws_a for h in scoped_hits)
    assert all(h["document_id"] != doc_b1 for h in scoped_hits)

    # 3. Active document selection scoping: deselecting doc_a2 excludes it from results
    selected_only = vec_svc.query_workspace(
        workspace_id=ws_a,
        active_document_ids=[doc_a1],
        query_embedding=_basis_vec(1),
        top_k=5,
    )
    assert all(h["document_id"] == doc_a1 for h in selected_only)

    # 4. Deletion cleanup: deleting doc_a1 leaves 0 chunks in ChromaDB
    vec_svc.delete_document_chunks(doc_a1)
    remaining = vec_svc.collection.get(where={"document_id": doc_a1})
    assert len(remaining["ids"]) == 0
