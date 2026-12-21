"""Studio grounding checks with a real isolated vector collection and no network calls."""

import uuid
from unittest.mock import Mock

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import AppError
from app.db.models import ApiUsageLog, Document, User, Workspace
from app.services.embedding_service import EmbeddingService
from app.services.llm_service import GeminiClient, GeminiTransportResponse, SlidingWindowRateLimiter
from app.services.vector_service import VectorService
from app.services.workspace_audio import WorkspaceAudioService


@pytest.fixture
def studio(test_settings: Settings, db_session: Session):
    owner = User(email="studio@campus.edu", full_name="Student", password_hash="unused")
    workspace = Workspace(owner=owner, name="Networks")
    other = Workspace(owner=owner, name="Other")
    db_session.add_all([workspace, other])
    db_session.flush()
    vectors = VectorService(test_settings.chroma_root)

    def add_doc(name, text, ws=workspace, selected=True, status="ready"):
        doc = Document(
            workspace_id=ws.id,
            original_filename=name,
            stored_path=name,
            sha256_hash="a" * 64,
            file_size_bytes=100,
            page_count=2,
            status=status,
            is_selected=selected,
        )
        db_session.add(doc)
        db_session.flush()
        chunk_id = f"{doc.id}_p2_c0"
        metadata = {
            "document_id": str(doc.id), "workspace_id": str(ws.id), "chunk_id": chunk_id,
            "file_name": name, "page_number": 2, "chunk_index": 0, "char_start": 0, "char_end": len(text),
        }
        # All chunks are equally similar. Filtering must come from workspace + active selection.
        vectors.upsert_chunks([chunk_id], [text], [[1.0, 0.0]], [metadata])
        return doc

    active = add_doc("tcp.pdf", "Slow start doubles the congestion window.")
    excluded = add_doc("excluded.pdf", "Private unselected notes.", selected=False)
    add_doc("pending.pdf", "Private pending notes.", status="pending")
    add_doc("other.pdf", "Private cross-workspace notes.", ws=other)
    db_session.commit()

    embedding = Mock(spec=EmbeddingService)
    embedding.embed_query.return_value = [1.0, 0.0]
    transport = Mock(return_value=GeminiTransportResponse(
        text="Slow start doubles the congestion window [1].", prompt_tokens=40, completion_tokens=9,
    ))
    llm = GeminiClient(test_settings, transport=transport, limiter=SlidingWindowRateLimiter())
    service = WorkspaceAudioService(test_settings, embedding, vectors, llm)
    return service, owner.id, workspace.id, active, excluded, transport


def test_studio_cites_selected_pdf_and_strips_spoken_markers(studio, db_session):
    service, uid, wid, active, _, transport = studio
    script, citations = service.generate(db_session, uid, wid, "")
    assert script == "Slow start doubles the congestion window."
    assert len(citations) == 1
    assert citations[0]["document_id"] == str(active.id)
    assert citations[0]["page_number"] == 2
    assert citations[0]["file_name"] == "tcp.pdf"
    prompt = transport.call_args.kwargs["user_prompt"]
    assert "Slow start" in prompt and "Private" not in prompt
    assert db_session.scalar(select(ApiUsageLog.endpoint)) == f"/workspaces/{wid}/audio-overview"


def test_studio_cache_changes_with_focus_content_and_selection(studio, db_session):
    service, uid, wid, active, excluded, transport = studio
    key = service.cache_key(db_session, uid, wid, "slow start")
    assert service.cache_key(db_session, uid, wid, "  Slow   start ") == key
    assert service.cache_key(db_session, uid, wid, "packet loss") != key
    excluded.sha256_hash = "b" * 64
    db_session.commit()
    assert service.cache_key(db_session, uid, wid, "slow start") == key
    active.sha256_hash = "c" * 64
    db_session.commit()
    changed = service.cache_key(db_session, uid, wid, "slow start")
    assert changed != key
    excluded.is_selected = True
    db_session.commit()
    assert service.cache_key(db_session, uid, wid, "slow start") != changed
    transport.assert_not_called()


def test_studio_rejects_wrong_owner_and_empty_selection_before_retrieval(studio, db_session):
    service, uid, wid, active, _, transport = studio
    for operation in (service.cache_key, service.generate):
        with pytest.raises(AppError) as err:
            operation(db_session, uuid.uuid4(), wid, "")
        assert err.value.status_code == 403
    active.is_selected = False
    db_session.commit()
    for operation in (service.cache_key, service.generate):
        with pytest.raises(AppError) as err:
            operation(db_session, uid, wid, "")
        assert err.value.code == "NO_ACTIVE_SOURCES"
    service.embedding_service.embed_query.assert_not_called()
    transport.assert_not_called()


def test_studio_rejects_weak_focus_or_empty_index_without_gemini(studio, db_session):
    service, uid, wid, active, _, transport = studio
    service.embedding_service.embed_query.return_value = [0.0, 1.0]
    with pytest.raises(AppError) as err:
        service.generate(db_session, uid, wid, "summary of volcanic eruptions")
    assert err.value.code == "INSUFFICIENT_EVIDENCE"
    service.embedding_service.embed_query.assert_called_once_with("summary of volcanic eruptions")
    service.vector_service.delete_document_chunks(active.id)
    with pytest.raises(AppError) as err:
        service.generate(db_session, uid, wid, "")
    assert err.value.code == "INSUFFICIENT_EVIDENCE"
    transport.assert_not_called()


def test_studio_rejects_uncited_invalid_or_refused_narration(studio, db_session):
    service, uid, wid, _, _, transport = studio
    for output in ("No references.", "INSUFFICIENT_EVIDENCE", "Partial [1] plus invented [9].", "[1]."):
        transport.return_value = GeminiTransportResponse(output, 20, 8)
        with pytest.raises(AppError) as err:
            service.generate(db_session, uid, wid, "slow start")
        assert err.value.code == "INSUFFICIENT_EVIDENCE"
