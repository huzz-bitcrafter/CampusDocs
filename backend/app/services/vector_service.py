"""ChromaDB wrapper enforcing mandatory workspace_id isolation (Rules.md §3.2 / POC-5)."""

from __future__ import annotations

import uuid
from pathlib import Path
from typing import Any

import chromadb

COLLECTION_NAME = "campusdocs_chunks"


REQUIRED_CHUNK_METADATA_KEYS = frozenset(
    {
        "workspace_id",
        "document_id",
        "file_name",
        "page_number",
        "chunk_id",
        "chunk_index",
        "char_start",
        "char_end",
    }
)


class VectorService:
    """Manages persistent ChromaDB chunks with unconditional workspace_id filtering."""

    def __init__(self, persist_dir: Path, collection_name: str = COLLECTION_NAME) -> None:
        self.persist_dir = Path(persist_dir)
        self.persist_dir.mkdir(parents=True, exist_ok=True)
        self.client = chromadb.PersistentClient(path=str(self.persist_dir))
        self.collection = self.client.get_or_create_collection(
            name=collection_name,
            metadata={"hnsw:space": "cosine"},
        )

    def upsert_chunks(
        self,
        ids: list[str],
        documents: list[str],
        embeddings: list[list[float]],
        metadatas: list[dict[str, Any]],
    ) -> None:
        if not ids:
            return
        for meta in metadatas:
            missing = REQUIRED_CHUNK_METADATA_KEYS - set(meta.keys())
            if missing:
                raise ValueError(
                    f"Vector chunk missing required canonical metadata keys: {sorted(missing)}"
                )
        self.collection.upsert(
            ids=ids,
            documents=documents,
            embeddings=embeddings,
            metadatas=metadatas,
        )

    def query_workspace(
        self,
        workspace_id: uuid.UUID | str,
        active_document_ids: list[uuid.UUID | str],
        query_embedding: list[float],
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        """Execute ChromaDB similarity search strictly scoped to workspace_id + active docs."""
        if not active_document_ids:
            return []
        ws_str = str(workspace_id)
        doc_strs = [str(d) for d in active_document_ids]
        where_filter: dict[str, Any] = {
            "$and": [
                {"workspace_id": ws_str},
                {"document_id": {"$in": doc_strs}},
            ]
        }
        res = self.collection.query(
            query_embeddings=[query_embedding],
            n_results=top_k,
            where=where_filter,
            include=["documents", "metadatas", "distances"],
        )
        docs = (res.get("documents") or [[]])[0]
        metas = (res.get("metadatas") or [[]])[0]
        dists = (res.get("distances") or [[]])[0]
        hits: list[dict[str, Any]] = []
        for text, meta, dist in zip(docs, metas, dists):
            if meta.get("workspace_id") != ws_str:
                continue
            similarity = max(0.0, min(1.0, 1.0 - float(dist)))
            hits.append(
                {
                    "chunk_id": meta["chunk_id"],
                    "workspace_id": meta["workspace_id"],
                    "document_id": meta["document_id"],
                    "file_name": meta["file_name"],
                    "page_number": int(meta["page_number"]),
                    "excerpt": text,
                    "similarity": round(similarity, 4),
                }
            )
        return hits

    def delete_document_chunks(self, document_id: uuid.UUID | str) -> None:
        self.collection.delete(where={"document_id": str(document_id)})

    def delete_workspace_chunks(self, workspace_id: uuid.UUID | str) -> None:
        self.collection.delete(where={"workspace_id": str(workspace_id)})
