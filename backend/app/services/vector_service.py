"""ChromaDB wrapper enforcing mandatory workspace_id and active-source isolation (Rules.md §3.2 / POC-5)."""

from __future__ import annotations

import json
import threading
import uuid
from pathlib import Path
from typing import Any

import chromadb
from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.db.models import Document

COLLECTION_NAME = "campusdocs_chunks"
ACTIVE_DOCUMENT_STATUSES: tuple[str, ...] = ("ready", "low_quality_warning")
DEFAULT_TOP_K = 5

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


def get_active_document_ids(db: Session, workspace_id: uuid.UUID) -> list[uuid.UUID]:
    """Return active (ready/low_quality_warning and is_selected) document IDs for a workspace."""
    rows = db.scalars(
        select(Document.id).where(
            Document.workspace_id == workspace_id,
            Document.status.in_(ACTIVE_DOCUMENT_STATUSES),
            Document.is_selected.is_(True),
        )
    ).all()
    if not rows:
        raise AppError(
            code="NO_ACTIVE_SOURCES",
            message=(
                "No active sources are selected in this workspace. "
                "Select at least one indexed source to run a grounded query."
            ),
            status_code=400,
        )
    return list(rows)


def source_signature(doc: Document) -> str:
    """Invalidate old answers and audio when evidence scope or its citation name changes."""
    base = f"{doc.id}:{doc.sha256_hash}"
    if doc.scope_range_json or doc.display_name:
        return base + ":" + json.dumps([doc.scope_range_json, doc.display_name], sort_keys=True)
    return base


def retrieval_options(docs: list[Document]) -> dict[str, Any]:
    scopes = {str(d.id): d.scope_range_json for d in docs if d.scope_range_json}
    names = {str(d.id): d.display_name for d in docs if d.display_name}
    return {"source_ranges": scopes, "display_names": names} if scopes or names else {}


def _document_filter(ids: list[str], scopes: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """Restrict each source before ranking. Out-of-range hits cannot use a top-k slot."""
    unlimited = [doc for doc in ids if not scopes.get(doc)]
    choices: list[dict[str, Any]] = []
    if unlimited:
        choices.append({"document_id": {"$in": unlimited}})
    for doc in ids:
        scope = scopes.get(doc)
        if not scope:
            continue
        if "page_start" in scope:
            limits = [{"page_number": {"$gte": scope["page_start"]}},
                      {"page_number": {"$lte": scope["page_end"]}}]
        else:
            # Captions and time windows intersect over a non-empty interval.
            limits = [{"start_sec": {"$lt": float(scope["end_sec"])}},
                      {"end_sec": {"$gt": float(scope["start_sec"])}}]
        choices.append({"$and": [{"document_id": doc}, *limits]})
    return choices[0] if len(choices) == 1 else {"$or": choices}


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
        top_k: int = DEFAULT_TOP_K,
        *,
        source_ranges: dict[str, dict[str, Any]] | None = None,
        display_names: dict[str, str] | None = None,
    ) -> list[dict[str, Any]]:
        """Execute ChromaDB similarity search strictly scoped to workspace_id + active docs."""
        ws_raw = str(workspace_id or "").strip()
        try:
            ws_str = str(uuid.UUID(ws_raw))
        except ValueError as exc:
            raise AppError(
                code="WORKSPACE_FORBIDDEN",
                message="A valid workspace_id is required for vector retrieval.",
                status_code=403,
            ) from exc

        doc_strs: list[str] = []
        for d in active_document_ids:
            d_raw = str(d or "").strip()
            if not d_raw:
                continue
            try:
                doc_strs.append(str(uuid.UUID(d_raw)))
            except ValueError as exc:
                raise AppError(
                    code="WORKSPACE_FORBIDDEN",
                    message="Invalid document_id supplied for vector retrieval.",
                    status_code=403,
                ) from exc

        if not doc_strs:
            raise AppError(
                code="NO_ACTIVE_SOURCES",
                message=(
                    "No active sources are selected in this workspace. "
                    "Select at least one indexed source to run a grounded query."
                ),
                status_code=400,
            )

        if top_k <= 0:
            raise ValueError("top_k must be positive.")

        if self.collection.count() == 0:
            return []

        where_filter: dict[str, Any] = {
            "$and": [
                {"workspace_id": ws_str},
                _document_filter(doc_strs, source_ranges or {}),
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
        allowed_docs = set(doc_strs)
        hits: list[dict[str, Any]] = []
        for text, meta, dist in zip(docs, metas, dists):
            if meta.get("workspace_id") != ws_str or meta.get("document_id") not in allowed_docs:
                continue
            similarity = round(max(0.0, min(1.0, 1.0 - float(dist))), 4)
            hits.append(
                {
                    "chunk_id": meta["chunk_id"],
                    "workspace_id": meta["workspace_id"],
                    "document_id": meta["document_id"],
                    "file_name": (display_names or {}).get(meta["document_id"], meta["file_name"]),
                    **{k: meta[k] for k in ("source_type", "start_sec", "end_sec") if k in meta},
                    "page_number": int(meta["page_number"]),
                    "chunk_index": int(meta.get("chunk_index", 0)),
                    "char_start": int(meta.get("char_start", 0)),
                    "char_end": int(meta.get("char_end", 0)),
                    "excerpt": text,
                    "similarity": similarity,
                    "score": similarity,
                }
            )
        return hits

    def query_workspace_active_docs(
        self,
        db: Session,
        workspace_id: uuid.UUID,
        query_embedding: list[float],
        top_k: int = DEFAULT_TOP_K,
    ) -> tuple[list[uuid.UUID], list[dict[str, Any]]]:
        """Resolve active DB sources for workspace_id and run strictly scoped vector retrieval."""
        active_ids = get_active_document_ids(db, workspace_id)
        documents = list(db.scalars(select(Document).where(
            Document.workspace_id == workspace_id, Document.id.in_(active_ids)
        )))
        hits = self.query_workspace(
            workspace_id=workspace_id,
            active_document_ids=active_ids,
            query_embedding=query_embedding,
            top_k=top_k,
            **retrieval_options(documents),
        )
        return active_ids, hits

    def delete_document_chunks(self, document_id: uuid.UUID | str) -> None:
        self.collection.delete(where={"document_id": str(document_id)})

    def delete_workspace_chunks(self, workspace_id: uuid.UUID | str) -> None:
        self.collection.delete(where={"workspace_id": str(workspace_id)})


_VECTOR_SERVICE_CACHE: dict[tuple[str, str], VectorService] = {}
_VECTOR_CACHE_LOCK = threading.Lock()


def get_shared_vector_service(
    persist_dir: Path,
    collection_name: str = COLLECTION_NAME,
) -> VectorService:
    """Return a process-wide cached VectorService singleton keyed by resolved store path."""
    resolved = str(Path(persist_dir).resolve())
    key = (resolved, collection_name)
    with _VECTOR_CACHE_LOCK:
        svc = _VECTOR_SERVICE_CACHE.get(key)
        if svc is None:
            svc = VectorService(persist_dir=persist_dir, collection_name=collection_name)
            _VECTOR_SERVICE_CACHE[key] = svc
        return svc


def get_vector_service(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> VectorService:
    """FastAPI dependency returning app.state singleton or shared VectorService."""
    state_svc = getattr(request.app.state, "vector_service", None)
    if (
        isinstance(state_svc, VectorService)
        and state_svc.persist_dir.resolve() == settings.chroma_root.resolve()
    ):
        return state_svc
    return get_shared_vector_service(settings.chroma_root)
