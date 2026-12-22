"""C-03 recent pages, scoped totals and end-to-end TXT/Markdown ingestion."""

from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session

from app.api.v1.chat import get_rag_service
from app.core.config import Settings
from app.core.security import create_access_token
from app.db.models import Document, Space, User, Workspace
from app.services.llm_service import GeminiClient, GeminiTransportResponse, SlidingWindowRateLimiter
from app.services.rag_service import RagService
from app.services.text_ingestion import PAGE_CHARS, extract_text_pages
from app.services.vector_service import get_shared_vector_service

HOME = "/api/v1/home/summary"
PAGES = "/api/v1/workspaces"


@pytest.fixture()
def accounts(db_session: Session, test_settings: Settings):
    users = [User(email=f"{name}@example.org", full_name=name, password_hash="unused")
             for name in ("student", "other")]
    db_session.add_all(users)
    db_session.commit()
    return [
        (user.id, {"Authorization": f"Bearer {create_access_token(str(user.id), test_settings)}"})
        for user in users
    ]


def test_home_summary_recent_by_visit_counts_all_pages_and_scopes_to_owner(
    client: TestClient, db_session: Session, accounts,
):
    (owner, headers), (other, other_headers) = accounts
    assert client.get(HOME).status_code == 401
    assert client.get(HOME, headers=headers).json() == {
        "recent": [], "counts": {"pages": 0, "spaces": 0, "files": 0},
    }
    pages = [Workspace(user_id=owner, name=f"Page {index}",
                       last_opened_at=datetime(2025, 5, index, tzinfo=timezone.utc))
             for index in range(1, 13)]
    unvisited = Workspace(user_id=owner, name="Unvisited")
    foreign = Workspace(user_id=other, name="Other", last_opened_at=datetime.now(timezone.utc))
    db_session.add_all([*pages, unvisited, foreign, Space(name="Owned", user_id=owner),
                        Space(name="Other", user_id=other)])
    db_session.flush()
    for page in [unvisited, pages[-1], pages[-1], foreign]:
        db_session.add(Document(workspace_id=page.id, original_filename="file.pdf", stored_path="private",
                                sha256_hash="a" * 64, file_size_bytes=10))
    db_session.commit()

    # A recent edit is not a visit.
    client.patch(f"{PAGES}/{pages[0].id}", json={"name": "Renamed"}, headers=headers).raise_for_status()
    summary = client.get(HOME, headers=headers).json()
    assert summary["counts"] == {"pages": 13, "spaces": 1, "files": 3}
    assert [p["id"] for p in summary["recent"]] == [str(p.id) for p in pages[::-1][:10]]
    assert summary["recent"][0]["doc_count"] == 2
    opened = client.post(f"{PAGES}/{unvisited.id}/touch", headers=headers).json()
    assert client.get(HOME, headers=headers).json()["recent"][0] == opened
    private = client.get(HOME, headers=other_headers).json()
    assert private["counts"] == {"pages": 1, "spaces": 1, "files": 1}
    assert [p["id"] for p in private["recent"]] == [str(foreign.id)]


def test_logical_pages_honor_form_feeds_and_word_boundaries_without_losing_text():
    first = "A" * 2550
    second = "B" * 1700
    third = "学" * (PAGE_CHARS + 3)
    source = f"\ufeff{first}\r\n\r\n{second}\f \f{third}"
    result = extract_text_pages(source.encode())
    assert result.status == "ready" and result.page_count == 4
    assert [p.page_number for p in result.pages] == [1, 2, 3, 4]
    assert [p.cleaned_text for p in result.pages] == [first, second, third[:PAGE_CHARS], third[PAGE_CHARS:]]


def test_text_rejections_are_per_file_and_do_not_create_rows_or_storage(
    client: TestClient, accounts, test_settings: Settings, monkeypatch: pytest.MonkeyPatch,
):
    (_, headers), _ = accounts
    wid = client.post(PAGES, json={"name": "Course"}, headers=headers).json()["id"]
    docs = f"{PAGES}/{wid}/documents"
    monkeypatch.setattr(test_settings, "MAX_PDF_BYTES", 64)
    reply = client.post(docs, headers=headers, files=[
        ("files", ("empty.txt", b"\xef\xbb\xbf \n ", "text/plain")),
        ("files", ("bad.md", b"\xffunfinished", "text/markdown")),
        ("files", ("binary.txt", b"Binary\x00stuff", "application/octet-stream")),
        ("files", ("disguised.txt", b"%PDF-1.7", "text/plain")),
        ("files", ("spoof.md", b"example", "application/pdf")),
        ("files", ("spoof.pdf", b"example", "text/plain")),
        ("files", ("huge.txt", b"A" * 65, "text/plain")),
    ])
    assert reply.status_code == 202 and not reply.json()["uploaded"]
    assert {item["filename"]: item["error_code"] for item in reply.json()["rejected"]} == {
        "empty.txt": "TEXT_EMPTY", "bad.md": "INVALID_TEXT", "binary.txt": "INVALID_TEXT",
        "disguised.txt": "UNSUPPORTED_FILE_TYPE", "spoof.md": "UNSUPPORTED_FILE_TYPE",
        "spoof.pdf": "UNSUPPORTED_FILE_TYPE", "huge.txt": "FILE_TOO_LARGE",
    }
    assert client.get(docs, headers=headers).json() == []
    assert not (test_settings.storage_root / "uploads" / wid).exists()


@pytest.mark.parametrize("filename,mime,kind", [
    ("revision.TXT", "text/plain; charset=utf-8", "text"),
    ("notes.md", "text/markdown", "markdown"),
    ("study.md", "application/octet-stream", "markdown"),
])
def test_text_upload_pages_download_retrieval_and_citations(
    client: TestClient, accounts, db_session: Session, test_settings: Settings,
    filename: str, mime: str, kind: str,
):
    (_, headers), (_, other) = accounts
    wid = client.post(PAGES, json={"name": "Networks"}, headers=headers).json()["id"]
    docs = f"{PAGES}/{wid}/documents"
    excerpt = "TCP slow start doubles the congestion window every round trip time."
    payload = f"\ufeff# Database notes\r\n\r\nA café uses relational tables.\f{excerpt}".encode()
    upload = {"files": ("../notes/" + filename, payload, mime)}
    assert client.post(docs, headers=other, files=upload).status_code == 403
    response = client.post(docs, headers=headers, files=upload)
    assert response.status_code == 202 and response.json()["rejected"] == []
    pending = response.json()["uploaded"][0]
    assert pending["source_type"] == kind and pending["status"] == "pending"
    assert pending["source_url"] is None and pending["display_name"] is None
    did = pending["id"]
    doc = client.get(docs, headers=headers).json()[0]
    assert doc["status"] == "ready" and doc["page_count"] == 2 and doc["chunk_count"] >= 2
    assert doc["is_selected"] and doc["original_filename"] == filename
    stored = db_session.get(Document, UUID(did))
    assert Path(stored.stored_path).name == did + Path(filename).suffix.lower()
    assert client.get("/api/v1/files", params={"source_type": kind}, headers=headers).json()[0]["id"] == did
    page_path = f"{docs}/{did}/pages"
    assert client.get(f"{page_path}/1", headers=headers).json()["cleaned_text"] == (
        "# Database notes\n\nA café uses relational tables."
    )
    assert client.get(f"{page_path}/2", headers=headers).json()["paragraphs"][0]["text"] == excerpt
    assert client.get(f"{page_path}/3", headers=headers).status_code == 404
    assert client.get(f"{page_path}/1", headers=other).status_code == 403
    assert client.get(f"{docs}/{did}/file", headers=other).status_code == 403
    download = client.get(f"{docs}/{did}/file", headers=headers)
    assert download.content == payload and download.headers["content-type"].startswith("text/plain")
    assert download.headers["content-disposition"].startswith("attachment")
    assert download.headers["x-content-type-options"] == "nosniff"

    # Local embeddings and Chroma are real. Only the Gemini transport is substituted.
    vectors = get_shared_vector_service(test_settings.chroma_root)
    metadata = vectors.collection.get(where={"document_id": did}, include=["metadatas"])["metadatas"]
    assert {m["source_type"] for m in metadata} == {kind}
    assert {m["page_number"] for m in metadata} == {1, 2}

    def transport(model_name, user_prompt, system_instruction, temperature, max_output_tokens):
        assert excerpt in user_prompt
        return GeminiTransportResponse(text="The window doubles each round trip [1].",
                                       prompt_tokens=64, completion_tokens=10)

    llm = GeminiClient(test_settings, transport=transport, limiter=SlidingWindowRateLimiter(15, 250_000))
    client.app.dependency_overrides[get_rag_service] = lambda: RagService(settings=test_settings, llm_client=llm)
    chats = f"{PAGES}/{wid}/conversations"
    cid = client.post(chats, headers=headers).json()["id"]
    query = f"{chats}/{cid}/query"
    request = {"question": "How does TCP slow start change the congestion window every round trip time?"}
    answer = client.post(query, headers=headers, json=request)
    assert answer.status_code == 200
    citation = answer.json()["assistant_message"]["citations"][0]
    assert citation["document_id"] == did and citation["file_name"] == filename
    assert citation["page_number"] == 2 and citation["excerpt"] == excerpt
    client.patch(f"{docs}/{did}", json={"is_selected": False}, headers=headers).raise_for_status()
    assert client.post(query, headers=headers, json=request).json()["error"]["code"] == "NO_ACTIVE_SOURCES"
    client.delete(f"{docs}/{did}", headers=headers).raise_for_status()
    assert not vectors.collection.get(where={"document_id": did})["ids"]
    assert not Path(stored.stored_path).exists()


def test_failed_vector_batch_is_cleaned_up(client, accounts, db_session, monkeypatch):
    from unittest.mock import Mock
    from app.services import ingestion_service

    _, headers = accounts[0]
    page = client.post(PAGES, headers=headers, json={"name": "Large source"}).json()
    docs = f"{PAGES}/{page['id']}/documents"
    fake = Mock()
    fake.upsert_chunks.side_effect = [None, RuntimeError("second batch failed")]
    chunk = Mock()
    chunk.to_metadata.return_value = {}
    monkeypatch.setattr(ingestion_service, "get_shared_vector_service", lambda *args: fake)
    monkeypatch.setattr(ingestion_service, "get_shared_embedding_service", lambda **kwargs: Mock())
    monkeypatch.setattr(ingestion_service.ChunkingService, "chunk_pages", lambda *a, **kw: [chunk] * 513)
    response = client.post(docs, headers=headers, files={
        "files": ("batch.md", b"# Course materials", "text/markdown"),
    })
    assert response.status_code == 202
    did = UUID(response.json()["uploaded"][0]["id"])
    assert fake.upsert_chunks.call_count == 2
    fake.delete_document_chunks.assert_called_once_with(did)
    db_session.expire_all()
    doc = db_session.get(Document, did)
    assert doc.status == "failed" and doc.error_code == "INDEXING_FAILED"
    assert doc.chunk_count == 0 and not doc.is_selected
