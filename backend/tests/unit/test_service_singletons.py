"""Unit tests verifying process-wide VectorService / EmbeddingService singleton reuse."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.services.embedding_service import EmbeddingService, get_shared_embedding_service
from app.services.vector_service import VectorService, get_shared_vector_service


def test_shared_singletons_reuse_identity_per_path_and_isolate_distinct_paths(tmp_path: Path) -> None:
    dir_a = tmp_path / "chroma_a"
    dir_b = tmp_path / "chroma_b"

    v1 = get_shared_vector_service(dir_a)
    v2 = get_shared_vector_service(dir_a)
    v3 = get_shared_vector_service(dir_b)

    assert v1 is v2
    assert v1 is not v3

    e1 = get_shared_embedding_service()
    e2 = get_shared_embedding_service()
    assert e1 is e2


def test_lifespan_attaches_singletons_to_app_state(test_settings: Settings) -> None:
    app = create_app(settings_override=test_settings)
    with TestClient(app) as tc:
        assert isinstance(app.state.vector_service, VectorService)
        assert isinstance(app.state.embedding_service, EmbeddingService)
        assert app.state.vector_service.persist_dir.resolve() == test_settings.chroma_root.resolve()
        res = tc.get("/api/v1/health")
        assert res.status_code == 200
        assert res.json()["chroma"] == "connected"
