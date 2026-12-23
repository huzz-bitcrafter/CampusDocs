"""C-04 routes with real local ingestion, a stub URL provider and a stub Gemini transport."""

import hashlib
import json
from pathlib import Path
from unittest.mock import Mock
from uuid import UUID

import pytest
from sqlalchemy import select

from app.core.errors import AppError
from app.core.security import create_access_token
from app.db.models import ApiUsageLog, Document, SourceSegment, User, Workspace
from app.services import llm_service, public_sources
from app.services.llm_service import GeminiTransportResponse, SlidingWindowRateLimiter
from app.services.public_sources import Caption, ImportedSource

PAGES = "/api/v1/workspaces"
VIDEO = "https://www.youtube.com/watch?v=abcdef12345"
ARTICLE = "https://example.org/study"
TEXT = ("Study networks in a café. " * 12).strip() + "\fReview questions"
INTRO = "Introduction to switching. " * 45
SECOND = "The router reads the destination address."


@pytest.fixture
def page(client, db_session, test_settings):
    owner, other = [
        User(email=f"{name}@example.org", full_name=name, password_hash="unused")
        for name in ("student", "other")
    ]
    workspace = Workspace(owner=owner, name="Networks")
    db_session.add_all([workspace, other])
    db_session.commit()
    client.headers["Authorization"] = f"Bearer {create_access_token(str(owner.id), test_settings)}"
    return f"{PAGES}/{workspace.id}", {"Authorization": f"Bearer {create_access_token(str(other.id), test_settings)}"}


@pytest.fixture(autouse=True)
def provider(monkeypatch):
    def fetch(url, transcript):
        if url == ARTICLE:
            return ImportedSource(ARTICLE, "web", "Café notes", TEXT)
        assert url == VIDEO
        return ImportedSource(
            VIDEO, "youtube", "Lecture 1", INTRO + "\n" + SECOND, "abcdef12345", 18,
            [Caption(0, 7.5, INTRO), Caption(7.5, 18, SECOND)],
        )

    stub = Mock(side_effect=fetch)
    monkeypatch.setattr(public_sources, "import_source", stub)
    return stub


@pytest.fixture
def video(client, page):
    root, _ = page
    reply = client.post(root + "/sources/url", json={"url": VIDEO})
    assert reply.status_code == 201, reply.text
    doc = reply.json()
    assert doc["source_type"] == "youtube" and doc["external_id"] == "abcdef12345"
    assert doc["duration_seconds"] == 18 and doc["source_url"] == VIDEO
    return f"{root}/documents/{doc['id']}"


@pytest.fixture
def gemini(monkeypatch):
    stub = Mock()
    limiter = SlidingWindowRateLimiter()
    monkeypatch.setattr(llm_service, "GoogleGenAITransport", lambda key: stub)
    monkeypatch.setattr(llm_service, "get_process_limiter", lambda settings: limiter)
    return stub


def test_web_import_download_ranges_and_reprocess(client, page, provider):
    root, other = page
    response = client.post(root + "/sources/url", json={"url": ARTICLE})
    assert response.status_code == 201, response.text
    assert response.json()["status"] == "pending"
    docs = root + "/documents"
    doc = client.get(docs).json()[0]
    url = f"{docs}/{doc['id']}"
    assert doc["status"] == "ready" and doc["source_type"] == "web" and doc["page_count"] == 2
    assert doc["display_name"] == "Café notes" and doc["source_url"] == ARTICLE
    assert not {"stored_path", "sha256_hash", "metadata_json"} & doc.keys()
    assert client.get(url + "/file", headers=other).status_code == 403
    assert client.get(url + "/file").content == TEXT.encode()
    assert client.get(url + "/pages/2").json()["cleaned_text"] == "Review questions"

    scope = {"page_start": 2, "page_end": 2}
    updates = {"display_name": "Revision", "scope_range_json": scope, "is_selected": False}
    updated = client.patch(url, json=updates).json()
    assert all(updated[key] == value for key, value in updates.items())
    assert updated["original_filename"] == doc["original_filename"]
    assert client.get(docs, params={"q": "revision"}).json() == [updated]
    assert client.get(PAGES).json()[0]["name"] == "Networks"
    for invalid in (
        {}, {"is_selected": None}, {"display_name": " "}, {"source_url": VIDEO},
        {"scope_range_json": {"page_start": 1, "page_end": 3}},
        {"scope_range_json": {"page_start": 2, "page_end": 1}},
        {"scope_range_json": {"page_start": 1.5, "page_end": 2}},
        {"scope_range_json": {"page_start": 1, "page_end": 2, "start_sec": 0}},
        {"scope_range_json": {"start_sec": 0, "end_sec": 1}},
    ):
        assert client.patch(url, json=invalid).status_code == 422
    retry = client.post(url + "/reprocess")
    assert retry.status_code == 202 and retry.json()["status"] == "pending"
    ready = client.get(docs).json()[0]
    assert ready["status"] == "ready" and not ready["is_selected"] and ready["scope_range_json"] == scope
    provider.assert_called_once_with(ARTICLE, None)
    cleared = client.patch(url, json={"display_name": None, "scope_range_json": None}).json()
    assert cleared["display_name"] is None and cleared["scope_range_json"] is None


def test_transcript_edit_replaces_file_hash_pages_and_old_vectors(client, page, video, db_session):
    doc_id = UUID(video.rsplit("/", 1)[1])
    doc = db_session.get(Document, doc_id)
    old_path, old_hash = Path(doc.stored_path), doc.sha256_hash
    vectors = client.app.state.vector_service.collection
    where = {"document_id": str(doc_id)}
    assert len(vectors.get(where=where)["ids"]) > 2
    segments = video + "/segments"
    lines = client.get(segments).json()
    assert [line["start_sec"] for line in lines] == [0, 7.5]
    assert [line["text"] for line in lines] == [INTRO, SECOND]
    changed = "Éthernet uses switches."
    edit = {"id": lines[0]["id"], "text": changed}
    second_doc = client.post(page[0] + "/sources/url", json={"url": VIDEO}).json()
    wrong_doc = f"{page[0]}/documents/{second_doc['id']}"
    assert client.patch(wrong_doc + "/segments", json=edit).status_code == 404
    assert client.patch(segments, json={**edit, "text": "  "}).status_code == 422
    reply = client.patch(segments, json=edit)
    assert reply.status_code == 200 and reply.json()[0]["text"] == changed
    assert not old_path.exists()
    db_session.refresh(doc)
    raw = (changed + "\n" + SECOND).encode()
    assert old_hash != doc.sha256_hash == hashlib.sha256(raw).hexdigest()
    assert doc.file_size_bytes == len(raw)
    assert client.get(video + "/pages/1").json()["cleaned_text"] == changed
    chunks = vectors.get(where=where, include=["documents", "metadatas"])
    assert len(chunks["documents"]) == 1
    assert chunks["documents"][0] == f"{changed} {SECOND}"
    assert chunks["metadatas"][0]["start_sec"] == 0
    assert chunks["metadatas"][0]["end_sec"] == 18
    assert chunks["metadatas"][0]["page_number"] == 1
    assert client.post(video + "/reprocess").status_code == 202
    assert client.get(video + "/file").content == raw
    assert client.get(segments).json() == reply.json()
    assert client.delete(video).status_code == 204
    assert db_session.scalar(select(SourceSegment).where(SourceSegment.document_id == doc_id)) is None
    assert vectors.get(where=where)["ids"] == []
    assert client.get(wrong_doc + "/segments").json()[0]["text"] == INTRO


def test_chapters_validation_regeneration_and_ai_quota(client, page, video, gemini, db_session, test_settings):
    root, _ = page
    generate = video + "/chapters/generate"
    segments = video + "/segments"
    chapters = segments + "?kind=chapter"
    client.patch(root, json={"ai_enabled": False}).raise_for_status()
    assert client.post(generate).json()["error"]["code"] == "AI_DISABLED"
    gemini.assert_not_called()
    client.patch(root, json={"ai_enabled": True}).raise_for_status()
    first = {"start_sec": 0, "title": "Switching", "summary": "The lecture introduces switching."}
    second = {"start_sec": 7.5, "title": "Routing", "summary": "Routers inspect the destination."}
    gemini.return_value = GeminiTransportResponse(json.dumps({"chapters": [first, second]}), 83, 20)
    reply = client.post(generate)
    assert reply.status_code == 200 and len(reply.json()) == 4
    original = client.get(chapters).json()
    assert [(item["title"], item["end_sec"]) for item in original] == [("Switching", 7.5), ("Routing", 18)]
    assert db_session.scalars(select(ApiUsageLog)).one().prompt_tokens == 83
    assert client.patch(segments, json={"id": original[0]["id"], "text": "Invalid"}).status_code == 404
    for invalid in ([second, first], [first, first], [first, {**second, "start_sec": 95}], []):
        gemini.return_value = GeminiTransportResponse(json.dumps({"chapters": invalid}), 75, 15)
        assert client.post(generate).json()["error"]["code"] == "INVALID_CHAPTERS"
        assert client.get(chapters).json() == original
    for invalid in ({"page_start": 1, "page_end": 1}, {"start_sec": 4, "end_sec": 4},
                    {"start_sec": 5, "end_sec": 19}, {"start_sec": -1, "end_sec": 7}):
        assert client.patch(video, json={"scope_range_json": invalid}).status_code == 422
    scope = {"start_sec": 8.25, "end_sec": 15}
    assert client.patch(video, json={"scope_range_json": scope}).json()["scope_range_json"] == scope
    outline = {"chapters": [{**second, "start_sec": 8.25}]}
    gemini.return_value = GeminiTransportResponse(json.dumps(outline), 50, 10)
    client.post(generate).raise_for_status()
    assert json.loads(gemini.call_args.kwargs["user_prompt"]) == [{"start_sec": 8.25, "text": SECOND}]
    assert [item["end_sec"] for item in client.get(chapters).json()] == [15]
    test_settings.GEMINI_FREE_RPD_LIMIT = 1
    gemini.reset_mock()
    assert client.post(generate).status_code == 429
    gemini.assert_not_called()
    first_line = client.get(segments + "?kind=transcript").json()[0]
    client.patch(segments, json={"id": first_line["id"], "text": "Edited"}).raise_for_status()
    assert client.get(chapters).json() == []


def test_owner_isolation_and_write_locks(client, video, page, provider, gemini):
    root, other = page
    provider.reset_mock()
    edit = {"id": client.get(video + "/segments").json()[0]["id"], "text": "Edit"}
    other_wid = client.post(PAGES, json={"name": "Other"}).json()["id"]
    assert client.get(video + "/segments", headers=other).status_code == 403
    assert client.get(video + "/file", headers=other).status_code == 403
    assert client.get(video.replace(root, f"{PAGES}/{other_wid}") + "/segments").status_code == 404
    client.patch(root, json={"is_locked": True}).raise_for_status()
    assert client.get(video + "/segments").status_code == 200
    for method, url, payload in [
        ("POST", root + "/sources/url", {"url": ARTICLE}),
        ("PATCH", video, {"display_name": "Foreign"}),
        ("PATCH", video + "/segments", edit),
        ("POST", video + "/reprocess", None),
        ("POST", video + "/chapters/generate", None),
        ("DELETE", video, None),
    ]:
        assert client.request(method, url, json=payload, headers=other).status_code == 403
        assert client.request(method, url, json=payload).status_code == 423
    provider.assert_not_called()
    gemini.assert_not_called()


def test_import_limit_counts_failed_attempts_without_creating_documents(client, page, provider, db_session):
    root, _ = page
    provider.side_effect = AppError("SOURCE_UNREACHABLE", "Unavailable", 502)
    for _ in range(10):
        assert client.post(root + "/sources/url", json={"url": ARTICLE}).status_code == 502
    assert client.post(root + "/sources/url", json={"url": ARTICLE}).status_code == 429
    assert provider.call_count == 10 and db_session.scalar(select(Document)) is None


def test_failed_vector_deletion_rolls_back_edit(client, video, monkeypatch, db_session):
    doc = db_session.get(Document, UUID(video.rsplit("/", 1)[1]))
    old_path = Path(doc.stored_path)
    segments = video + "/segments"
    original = client.get(segments).json()
    monkeypatch.setattr(client.app.state.vector_service, "delete_document_chunks", Mock(side_effect=RuntimeError))
    reply = client.patch(segments, json={"id": original[0]["id"], "text": "New text"})
    assert reply.status_code == 503
    assert client.get(segments).json() == original
    assert client.get(video + "/file").content == (INTRO + "\n" + SECOND).encode()
    assert list(old_path.parent.iterdir()) == [old_path]
    db_session.refresh(doc)
    assert doc.status == "ready"
