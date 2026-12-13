"""Integration tests for T9 conversation history and nested RAG query endpoint."""

from __future__ import annotations

import uuid
from typing import Generator

import pymupdf
from fastapi.testclient import TestClient
from google.genai import errors as genai_errors
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.chat import get_rag_service
from app.core.config import Settings, get_settings
from app.db.models import Message
from app.db.session import get_db
from app.main import create_app
from app.services.llm_service import (
    GeminiClient,
    GeminiTransportResponse,
    SlidingWindowRateLimiter,
)
from app.services.rag_service import RagService


def _make_pdf(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    raw = doc.tobytes()
    doc.close()
    return raw


def _register(client: TestClient, email: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": email.split("@")[0], "password": "Password123!"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_conversations_crud_nested_rag_query_cache_oos_and_429(
    test_settings: Settings,
    db_session: Session,
) -> None:
    transport_calls: list[str] = []
    force_429 = [False]

    def stub_transport(
        model_name: str,
        user_prompt: str,
        system_instruction: str,
        temperature: float,
        max_output_tokens: int,
    ) -> GeminiTransportResponse:
        transport_calls.append(user_prompt)
        if force_429[0]:
            raise genai_errors.APIError(
                code=429,
                response_json={"error": {"code": 429, "message": "Quota exceeded"}},
                response=None,
            )
        return GeminiTransportResponse(
            text="TCP slow start doubles cwnd per RTT [1] while congestion avoidance grows linearly [2].",
            prompt_tokens=215,
            completion_tokens=28,
        )

    application = create_app(settings_override=test_settings)

    def _override_db() -> Generator[Session, None, None]:
        yield db_session

    def _override_rag() -> RagService:
        llm = GeminiClient(
            settings=test_settings,
            limiter=SlidingWindowRateLimiter(rpm_limit=15, tpm_limit=250_000),
            transport=stub_transport,
            sleeper=lambda _: None,
            max_retries=1,
            enable_fallback=False,
        )
        return RagService(settings=test_settings, llm_client=llm)

    application.dependency_overrides[get_db] = _override_db
    application.dependency_overrides[get_settings] = lambda: test_settings
    application.dependency_overrides[get_rag_service] = _override_rag

    with TestClient(application) as tc:
        headers_a = _register(tc, "chat_a@campus.edu")
        headers_b = _register(tc, "chat_b@campus.edu")

        ws_a = tc.post(
            "/api/v1/workspaces",
            json={"name": "Computer Networks", "subject_code": "EC701"},
            headers=headers_a,
        ).json()["id"]
        ws_b = tc.post(
            "/api/v1/workspaces",
            json={"name": "DBMS", "subject_code": "CS304"},
            headers=headers_a,
        ).json()["id"]

        # Auth + cross-user gates
        assert tc.get(f"/api/v1/workspaces/{ws_a}/conversations").status_code == 401
        assert tc.get(f"/api/v1/workspaces/{ws_a}/conversations", headers=headers_b).status_code == 403

        # Create conversation
        c_res = tc.post(
            f"/api/v1/workspaces/{ws_a}/conversations",
            json={},
            headers=headers_a,
        )
        assert c_res.status_code == 201
        cid = c_res.json()["id"]
        assert c_res.json()["title"] == "New Study Conversation"

        # Wrong workspace -> 404
        assert (
            tc.get(
                f"/api/v1/workspaces/{ws_b}/conversations/{cid}/messages",
                headers=headers_a,
            ).status_code
            == 404
        )

        # Query with 0 active sources -> 400 NO_ACTIVE_SOURCES
        no_src = tc.post(
            f"/api/v1/workspaces/{ws_a}/conversations/{cid}/query",
            json={"question": "Explain TCP slow start", "input_mode": "text"},
            headers=headers_a,
        )
        assert no_src.status_code == 400
        assert no_src.json()["error"]["code"] == "NO_ACTIVE_SOURCES"

        # Upload two TCP/UDP PDFs to ws_a and one unrelated DBMS PDF to ws_b
        tc.post(
            f"/api/v1/workspaces/{ws_a}/documents",
            files=[
                (
                    "files",
                    (
                        "unit3_slow_start.pdf",
                        _make_pdf("TCP slow start initializes cwnd to one MSS and doubles cwnd per RTT."),
                        "application/pdf",
                    ),
                ),
                (
                    "files",
                    (
                        "unit3_avoidance.pdf",
                        _make_pdf("TCP congestion avoidance increases cwnd linearly after ssthresh."),
                        "application/pdf",
                    ),
                ),
            ],
            headers=headers_a,
        )
        tc.post(
            f"/api/v1/workspaces/{ws_b}/documents",
            files=[
                (
                    "files",
                    (
                        "dbms_bcnf.pdf",
                        _make_pdf("BCNF decomposition eliminates functional dependency anomalies."),
                        "application/pdf",
                    ),
                )
            ],
            headers=headers_a,
        )

        # Grounded query -> returns exact nested QueryResponse (Contract Item 1)
        q_res = tc.post(
            f"/api/v1/workspaces/{ws_a}/conversations/{cid}/query",
            json={
                "question": "How do TCP slow start and congestion avoidance adjust cwnd?",
                "input_mode": "voice",
            },
            headers=headers_a,
        )
        assert q_res.status_code == 200
        q_body = q_res.json()
        assert set(q_body.keys()) == {"user_message", "assistant_message", "cached"}
        assert q_body["cached"] is False

        u_msg = q_body["user_message"]
        a_msg = q_body["assistant_message"]
        assert u_msg["role"] == "user"
        assert u_msg["input_mode"] == "voice"
        assert a_msg["role"] == "assistant"
        assert a_msg["insufficient_evidence"] is False
        assert a_msg["cached"] is False
        assert len(a_msg["citations"]) == 2
        for cit in a_msg["citations"]:
            assert set(cit.keys()) >= {
                "index",
                "document_id",
                "file_name",
                "page_number",
                "chunk_id",
                "excerpt",
                "score",
            }
            assert cit["file_name"] != "dbms_bcnf.pdf"
        assert len(transport_calls) == 1

        # Verify persisted DB telemetry & query_cache_key on assistant message
        db_asst = db_session.get(Message, uuid.UUID(a_msg["id"]))
        assert db_asst is not None
        assert db_asst.model_name == "gemini-3.5-flash-lite"
        assert db_asst.prompt_tokens == 215
        assert db_asst.completion_tokens == 28
        assert db_asst.query_cache_key is not None

        # Verify auto-title + search filter on GET /conversations
        convs = tc.get(
            f"/api/v1/workspaces/{ws_a}/conversations?q=slow+start",
            headers=headers_a,
        ).json()
        assert len(convs) == 1
        assert convs[0]["title"].startswith("How do TCP slow start")

        # Repeat identical query -> hits cache without calling transport
        q_cached = tc.post(
            f"/api/v1/workspaces/{ws_a}/conversations/{cid}/query",
            json={
                "question": "  How do TCP slow start and congestion avoidance adjust cwnd? ",
                "input_mode": "text",
            },
            headers=headers_a,
        )
        assert q_cached.status_code == 200
        assert q_cached.json()["cached"] is True
        assert q_cached.json()["assistant_message"]["cached"] is True
        assert len(transport_calls) == 1

        # Out-of-scope query (including WS B topic!) -> refusal without calling Gemini
        oos_res = tc.post(
            f"/api/v1/workspaces/{ws_a}/conversations/{cid}/query",
            json={
                "question": "Who won the ICC Cricket World Cup 2023?",
                "input_mode": "text",
            },
            headers=headers_a,
        )
        assert oos_res.status_code == 200
        assert oos_res.json()["assistant_message"]["insufficient_evidence"] is True
        assert oos_res.json()["assistant_message"]["citations"] == []
        assert len(transport_calls) == 1

        # GET /messages returns full chronological history with strict user->assistant ordering
        hist = tc.get(
            f"/api/v1/workspaces/{ws_a}/conversations/{cid}/messages",
            headers=headers_a,
        )
        assert hist.status_code == 200
        hist_items = hist.json()
        assert len(hist_items) == 6
        assert [m["role"] for m in hist_items] == [
            "user",
            "assistant",
            "user",
            "assistant",
            "user",
            "assistant",
        ]
        for idx in range(0, len(hist_items), 2):
            assert hist_items[idx + 1]["created_at"] > hist_items[idx]["created_at"]

        # Simulated 429 on fresh query -> returns 429 GEMINI_RATE_LIMITED cleanly
        force_429[0] = True
        rate_res = tc.post(
            f"/api/v1/workspaces/{ws_a}/conversations/{cid}/query",
            json={"question": "What does ssthresh mean in TCP?", "input_mode": "text"},
            headers=headers_a,
        )
        assert rate_res.status_code == 429
        assert rate_res.json()["error"]["code"] == "GEMINI_RATE_LIMITED"

        # Delete conversation cascades messages cleanly
        assert (
            tc.delete(
                f"/api/v1/workspaces/{ws_a}/conversations/{cid}",
                headers=headers_a,
            ).status_code
            == 204
        )
        db_session.expire_all()
        assert (
            db_session.scalars(
                select(Message).where(Message.conversation_id == uuid.UUID(cid))
            ).all()
            == []
        )
