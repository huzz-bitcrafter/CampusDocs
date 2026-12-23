"""C-05 integration and unit tests for 4 chat modes, Google Search grounding, controls, and SSE."""

from __future__ import annotations

import json
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest

from app.core.security import create_access_token
from app.db.models import Conversation, Document, Message, User, Workspace
from app.services import llm_service
from app.services.chat_modes import (
    build_mode_system_instruction,
    chunk_text_for_sse,
    compute_mode_cache_key,
    extract_web_citations,
    validate_web_and_doc_markers,
)
from app.services.llm_service import GeminiTransportResponse, SlidingWindowRateLimiter
from app.services.rag_service import INSUFFICIENT_EVIDENCE_MESSAGE


def _grounding(urls: list[tuple[str, str]], queries: list[str] | None = None):
    return SimpleNamespace(
        web_search_queries=queries or [],
        grounding_chunks=[
            SimpleNamespace(web=SimpleNamespace(uri=uri, title=title))
            for uri, title in urls
        ],
        grounding_supports=[
            SimpleNamespace(
                segment=SimpleNamespace(text=f"Snippet for {title}"),
                grounding_chunk_indices=[idx],
            )
            for idx, (_, title) in enumerate(urls)
        ],
    )


def test_extract_web_citations_blocks_unsafe_schemes_and_deduplicates():
    meta = _grounding(
        [
            ("https://www.example.edu/notes", "Example Notes"),
            ("https://www.example.edu/notes", "Duplicate"),
            ("javascript:alert(1)", "Evil JS"),
            ("data:text/html,hi", "Evil Data"),
            ("http://docs.python.org/3/", "Python Docs"),
        ],
        queries=["linear algebra row picture", "linear algebra row picture"],
    )
    cites, queries = extract_web_citations(meta)
    assert len(cites) == 2
    assert cites[0]["index"] == 1 and cites[0]["domain"] == "example.edu"
    assert cites[1]["index"] == 2 and cites[1]["domain"] == "docs.python.org"
    assert queries == ["linear algebra row picture"]


def test_validate_web_and_doc_markers_enforces_mode_hygiene():
    web = [{"index": 1, "title": "Docs", "url": "https://example.edu", "domain": "example.edu", "snippet": ""}]
    text, used, stripped = validate_web_and_doc_markers("Fact [1] and web [W1] bad [W9].", "web", web)
    assert "[1]" not in text and "[W1]" in text and "[W9]" not in text
    assert [c["index"] for c in used] == [1] and stripped == [9]

    gen_text, gen_used, gen_stripped = validate_web_and_doc_markers("Claim [1] and [W1].", "general", web)
    assert "[1]" not in gen_text and "[W1]" not in gen_text
    assert gen_used == [] and gen_stripped == [1]

    src_text, src_used, src_stripped = validate_web_and_doc_markers("Claim [1] and [W2].", "sources", web)
    assert "[1]" in src_text and "[W2]" not in src_text
    assert src_used == [] and src_stripped == [2]


def test_mode_cache_key_separates_modes_and_models():
    wid = uuid4()
    k_src = compute_mode_cache_key(
        workspace_id=wid, chat_mode="sources", model_name="gemini-2.5-flash",
        active_doc_signatures=["d1:h1"], question="What is TCP?",
    )
    k_web = compute_mode_cache_key(
        workspace_id=wid, chat_mode="web", model_name="gemini-2.5-flash",
        active_doc_signatures=["d1:h1"], question="What is TCP?",
    )
    k_hyb = compute_mode_cache_key(
        workspace_id=wid, chat_mode="hybrid", model_name="gemini-2.5-flash",
        active_doc_signatures=["d1:h1"], question="What is TCP?",
    )
    k_gen = compute_mode_cache_key(
        workspace_id=wid, chat_mode="general", model_name="gemini-2.5-flash",
        active_doc_signatures=["d1:h1"], question="What is TCP?",
    )
    assert len({k_src, k_web, k_hyb, k_gen}) == 4


def test_prompt_instructions_include_injection_guard_and_quiz_lock():
    inst = build_mode_system_instruction(
        "hybrid",
        {"role": "learning_guide", "length": "shorter", "custom_instructions": "Use SI units."},
        quiz_context={"question_id": "q1"},
    )
    assert "untrusted data" in inst.lower()
    assert "QUIZ TUTOR LOCK" in inst
    assert "Learning Guide" in inst
    assert "Use SI units." in inst


def test_sse_chunker_preserves_citation_markers():
    text = "The row picture shows intersecting lines [1][2] and modern context [W1] clearly."
    chunks = chunk_text_for_sse(text, target_size=24)
    assert "".join(chunks) == text
    assert all(("[1]" in c or "[" not in c or "]" in c) for c in chunks)


@pytest.fixture
def chat_env(client, db_session, test_settings, monkeypatch):
    owner = User(email="c05-owner@campus.edu", full_name="Owner", password_hash="unused")
    other = User(email="c05-other@campus.edu", full_name="Other", password_hash="unused")
    ws = Workspace(owner=owner, name="Operating Systems", subject_code="CS306")
    db_session.add_all([ws, other])
    db_session.commit()
    wid = ws.id
    owner_hdr = {"Authorization": f"Bearer {create_access_token(str(owner.id), test_settings)}"}
    other_hdr = {"Authorization": f"Bearer {create_access_token(str(other.id), test_settings)}"}

    stub = Mock()
    limiter = SlidingWindowRateLimiter()
    monkeypatch.setattr(llm_service, "GoogleGenAITransport", lambda key: stub)
    monkeypatch.setattr(llm_service, "get_process_limiter", lambda s: limiter)

    conv = client.post(f"/api/v1/workspaces/{wid}/conversations", headers=owner_hdr, json={}).json()
    return {
        "ws": ws,
        "wid": wid,
        "cid": conv["id"],
        "owner": owner_hdr,
        "other": other_hdr,
        "gemini": stub,
    }


def _seed_doc(client, db_session, ws, content: str):
    doc = Document(
        workspace_id=ws.id,
        original_filename="notes.pdf",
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
    vs = client.app.state.vector_service
    from app.services.embedding_service import get_shared_embedding_service
    emb = get_shared_embedding_service("all-MiniLM-L6-v2").embed_texts([content])
    vs.upsert_chunks(
        ids=[f"{doc.id}_p1_c0"],
        documents=[content],
        embeddings=emb,
        metadatas=[{
            "workspace_id": str(ws.id),
            "document_id": str(doc.id),
            "file_name": "notes.pdf",
            "page_number": 1,
            "chunk_id": f"{doc.id}_p1_c0",
            "chunk_index": 0,
            "char_start": 0,
            "char_end": len(content),
        }],
    )
    return doc


def test_models_conversation_patch_feedback_and_isolation(client, chat_env):
    base = f"/api/v1/workspaces/{chat_env['wid']}/conversations"
    models = client.get(f"{base}/models", headers=chat_env["owner"])
    assert models.status_code == 200 and len(models.json()) >= 2
    model_id = models.json()[0]["id"]

    # Reject unknown model
    bad = client.patch(f"{base}/{chat_env['cid']}", headers=chat_env["owner"], json={"model_name": "gpt-99-fake"})
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "INVALID_CHAT_MODEL"

    # Persist settings & rename
    patched = client.patch(
        f"{base}/{chat_env['cid']}",
        headers=chat_env["owner"],
        json={
            "title": "Exam prep",
            "chat_mode": "web",
            "model_name": model_id,
            "chat_settings_json": {"role": "learning_guide", "length": "shorter", "custom_instructions": "Be brief."},
        },
    )
    assert patched.status_code == 200
    body = patched.json()
    assert body["title"] == "Exam prep" and body["chat_mode"] == "web" and body["model_name"] == model_id
    assert body["chat_settings_json"]["role"] == "learning_guide"

    # Other account forbidden
    assert client.get(f"{base}/models", headers=chat_env["other"]).status_code == 403
    assert client.patch(f"{base}/{chat_env['cid']}", headers=chat_env["other"], json={"title": "Hack"}).status_code == 403


def test_all_four_chat_modes_and_feedback(client, db_session, chat_env):
    base = f"/api/v1/workspaces/{chat_env['wid']}/conversations/{chat_env['cid']}"
    gemini = chat_env["gemini"]

    # 1. General mode works with ZERO sources attached and strips hallucinated markers.
    gemini.return_value = GeminiTransportResponse("Entropy measures disorder [1] [W1].", 20, 10)
    r_gen = client.post(f"{base}/query", headers=chat_env["owner"], json={"question": "Explain entropy", "chat_mode": "general"})
    assert r_gen.status_code == 200, r_gen.text
    m_gen = r_gen.json()["assistant_message"]
    assert m_gen["chat_mode"] == "general" and m_gen["grounding_status"] == "general_fallback"
    assert "[1]" not in m_gen["content"] and "[W1]" not in m_gen["content"]
    assert m_gen["citations"] == [] and m_gen["web_citations"] == []

    # 2. Web mode invokes Google Search grounding and returns validated [W1] links.
    gemini.return_value = GeminiTransportResponse(
        "Latest HTTP/3 overview [W1] [2].",
        25, 12,
        grounding_metadata=_grounding([("https://datatracker.ietf.org/doc/rfc9114/", "RFC 9114 HTTP/3")], ["HTTP/3 RFC"]),
    )
    r_web = client.post(f"{base}/query", headers=chat_env["owner"], json={"question": "What is HTTP/3?", "chat_mode": "web"})
    assert r_web.status_code == 200, r_web.text
    assert gemini.call_args.kwargs.get("use_google_search") is True
    m_web = r_web.json()["assistant_message"]
    assert m_web["chat_mode"] == "web" and m_web["grounding_status"] == "web_only"
    assert "[2]" not in m_web["content"] and "[W1]" in m_web["content"]
    assert m_web["web_citations"][0]["domain"] == "datatracker.ietf.org"
    assert m_web["search_queries"] == ["HTTP/3 RFC"]

    # Persist thumbs-up feedback on message
    fb = client.patch(f"{base}/messages/{m_web['id']}/feedback", headers=chat_env["owner"], json={"helpful": "up"})
    assert fb.status_code == 200 and fb.json()["helpful"] == "up"
    assert client.patch(f"{base}/messages/{m_web['id']}/feedback", headers=chat_env["other"], json={"helpful": "down"}).status_code == 403

    # 3. Seed a source document, test Hybrid (sources + web) and Sources (strict refusal).
    _seed_doc(client, db_session, chat_env["ws"], "Deadlock requires mutual exclusion, hold and wait, no preemption, and circular wait.")
    gemini.return_value = GeminiTransportResponse(
        "Deadlock needs the four Coffman conditions [1] and modern kernels also use lockdep [W1].",
        40, 20,
        grounding_metadata=_grounding([("https://kernel.org/doc/lockdep", "Linux Lockdep")], ["linux deadlock lockdep"]),
    )
    r_hyb = client.post(
        f"{base}/query",
        headers=chat_env["owner"],
        json={"question": "What are the four Coffman conditions for deadlock?", "chat_mode": "hybrid"},
    )
    assert r_hyb.status_code == 200, r_hyb.text
    m_hyb = r_hyb.json()["assistant_message"]
    assert m_hyb["chat_mode"] == "hybrid" and m_hyb["grounding_status"] == "sources_and_web"
    assert len(m_hyb["citations"]) == 1 and len(m_hyb["web_citations"]) == 1

    # Strict sources mode refuses unsupported question with 0 fabricated citations.
    gemini.return_value = GeminiTransportResponse("INSUFFICIENT_EVIDENCE", 10, 5)
    r_src = client.post(
        f"{base}/query",
        headers=chat_env["owner"],
        json={"question": "What is the capital of Mars in 2099?", "chat_mode": "sources"},
    )
    assert r_src.status_code == 200
    m_src = r_src.json()["assistant_message"]
    assert m_src["chat_mode"] == "sources" and m_src["insufficient_evidence"] is True
    assert m_src["citations"] == [] and m_src["content"] == INSUFFICIENT_EVIDENCE_MESSAGE


def test_sse_stream_emits_events_and_persists_only_on_completion(client, db_session, chat_env):
    base = f"/api/v1/workspaces/{chat_env['wid']}/conversations/{chat_env['cid']}"
    gemini = chat_env["gemini"]
    gemini.return_value = GeminiTransportResponse("Streaming works cleanly in general mode.", 18, 9)

    resp = client.post(
        f"{base}/query/stream",
        headers=chat_env["owner"],
        json={"question": "Hello stream", "chat_mode": "general"},
    )
    assert resp.status_code == 200
    assert "text/event-stream" in resp.headers["content-type"]
    events = []
    for block in resp.text.strip().split("\n\n"):
        lines = block.splitlines()
        ev = lines[0].removeprefix("event: ").strip()
        data = json.loads(lines[1].removeprefix("data: "))
        events.append((ev, data))
    names = [e[0] for e in events]
    assert names[0] == "meta" and "token" in names and "citations" in names and names[-1] == "done"
    assert "".join(e[1]["delta"] for e in events if e[0] == "token") == "Streaming works cleanly in general mode."

    # Verify DB persisted the completed pair.
    msgs = client.get(f"{base}/messages", headers=chat_env["owner"]).json()
    assert len(msgs) == 2

    # Error event (e.g. sources mode with 0 active sources) must NOT persist an incomplete turn.
    err_resp = client.post(
        f"{base}/query/stream",
        headers=chat_env["owner"],
        json={"question": "Fail with no sources", "chat_mode": "sources"},
    )
    assert err_resp.status_code == 200
    assert "event: error" in err_resp.text and "NO_ACTIVE_SOURCES" in err_resp.text
    assert len(client.get(f"{base}/messages", headers=chat_env["owner"]).json()) == 2
