"""Local Sentence Transformers embedding service (all-MiniLM-L6-v2, 384-d)."""

from __future__ import annotations

import os
import threading
from functools import lru_cache

from fastapi import Depends, Request

# Bypass hf-xet CAS endpoint flakiness on restricted/slower networks
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

from sentence_transformers import SentenceTransformer  # noqa: E402

from app.core.config import Settings, get_settings  # noqa: E402

DEFAULT_EMBEDDING_MODEL = "all-MiniLM-L6-v2"
DEFAULT_BATCH_SIZE = 32


@lru_cache(maxsize=2)
def _load_sentence_transformer(model_name: str) -> SentenceTransformer:
    try:
        return SentenceTransformer(model_name, local_files_only=True)
    except Exception:
        return SentenceTransformer(model_name)


class EmbeddingService:
    """Computes normalized 384-d embeddings in batches using approved local model."""

    def __init__(
        self,
        model_name: str = DEFAULT_EMBEDDING_MODEL,
        batch_size: int = DEFAULT_BATCH_SIZE,
    ) -> None:
        if batch_size <= 0:
            raise ValueError("batch_size must be positive.")
        self.model_name = model_name
        self.batch_size = batch_size

    def warmup(self) -> None:
        """Eagerly load and cache the local SentenceTransformer model."""
        _load_sentence_transformer(self.model_name)

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        model = _load_sentence_transformer(self.model_name)
        vectors = model.encode(
            texts,
            batch_size=self.batch_size,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
        return [vec.tolist() for vec in vectors]

    def embed_query(self, query: str) -> list[float]:
        return self.embed_texts([query])[0]


_EMBEDDING_SERVICE_CACHE: dict[tuple[str, int], EmbeddingService] = {}
_EMBEDDING_CACHE_LOCK = threading.Lock()


def get_shared_embedding_service(
    model_name: str = DEFAULT_EMBEDDING_MODEL,
    batch_size: int = DEFAULT_BATCH_SIZE,
) -> EmbeddingService:
    """Return a process-wide cached EmbeddingService instance."""
    key = (model_name, batch_size)
    with _EMBEDDING_CACHE_LOCK:
        svc = _EMBEDDING_SERVICE_CACHE.get(key)
        if svc is None:
            svc = EmbeddingService(model_name=model_name, batch_size=batch_size)
            _EMBEDDING_SERVICE_CACHE[key] = svc
        return svc


def get_embedding_service(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> EmbeddingService:
    """FastAPI dependency returning app.state singleton or shared EmbeddingService."""
    state_svc = getattr(request.app.state, "embedding_service", None)
    if isinstance(state_svc, EmbeddingService) and state_svc.model_name == settings.EMBEDDING_MODEL:
        return state_svc
    return get_shared_embedding_service(model_name=settings.EMBEDDING_MODEL)
