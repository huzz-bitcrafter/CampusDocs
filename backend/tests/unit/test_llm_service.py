"""Unit tests for GeminiClient rate limiter, exponential backoff, caching, and usage logs."""

from __future__ import annotations

import uuid

import pytest
from google.genai import errors as genai_errors
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import AppError
from app.core.security import hash_password
from app.db.models import ApiUsageLog, Conversation, Message, User, Workspace
from app.services.llm_service import (
    GeminiClient,
    GeminiTransportResponse,
    GoogleGenAITransport,
    SlidingWindowRateLimiter,
    build_grounded_prompt,
    compute_query_cache_key,
)


class _DummyHeaders(dict):
    pass


class _DummyResponse:
    def __init__(self, headers: dict[str, str] | None = None) -> None:
        self.headers = _DummyHeaders(headers or {})


def _make_api_error(code: int, retry_after: str | None = None) -> genai_errors.APIError:
    resp = _DummyResponse({"Retry-After": retry_after} if retry_after else {})
    return genai_errors.APIError(
        code=code,
        response_json={"error": {"code": code, "message": f"HTTP {code}"}},
        response=resp,  # type: ignore[arg-type]
    )


def test_sliding_window_limiter_math_and_429_when_wait_exceeds_budget() -> None:
    now = [100.0]
    sleeps: list[float] = []

    def clock() -> float:
        return now[0]

    def sleeper(dt: float) -> None:
        sleeps.append(dt)
        now[0] += dt

    limiter = SlidingWindowRateLimiter(
        rpm_limit=2,
        tpm_limit=100,
        window_seconds=60.0,
        clock=clock,
        sleeper=sleeper,
    )
    limiter.acquire(40)
    now[0] += 10.0  # t=110
    limiter.acquire(40)
    assert limiter.snapshot() == (2, 80)

    # At t=110, 3rd call must wait 50s -> exceeds max_wait_seconds=5 -> raises 429
    with pytest.raises(AppError) as rate_err:
        limiter.acquire(10, max_wait_seconds=5.0)
    assert rate_err.value.code == "GEMINI_RATE_LIMITED"
    assert rate_err.value.status_code == 429
    assert rate_err.value.details["retry_after_seconds"] == 50

    # Advance to t=158 -> only 2s left until oldest (t=100) expires -> sleeps 2s and succeeds
    now[0] = 158.0
    limiter.acquire(50, max_wait_seconds=5.0)
    assert len(sleeps) == 1
    assert sleeps[0] == pytest.approx(2.0)
    assert limiter.snapshot() == (2, 90)


def test_build_grounded_prompt_caps_chunks_at_5000_chars_and_4_turns() -> None:
    chunks = [
        {
            "file_name": f"doc_{i}.pdf",
            "page_number": i + 1,
            "excerpt": ("A" * 1800),
        }
        for i in range(6)
    ]
    history = [
        {"role": "user" if i % 2 == 0 else "assistant", "content": f"Turn {i}"}
        for i in range(8)
    ]
    prompt, capped = build_grounded_prompt(
        "Explain slow start",
        chunks,
        history=history,
        max_context_chars=5000,
        max_history_turns=4,
    )
    assert len(capped) <= 5
    assert sum(len(c["excerpt"]) for c in capped) <= 5000
    assert "Turn 3" not in prompt
    for idx in (4, 5, 6, 7):
        assert f"Turn {idx}" in prompt


def test_backoff_3_retries_honors_retry_after_and_logs_429(
    test_settings: Settings,
    db_session: Session,
) -> None:
    user = User(
        email="llm_backoff@campus.edu",
        full_name="LLM Tester",
        password_hash=hash_password("Password123!"),
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    ws_id = uuid.uuid4()

    sleeps: list[float] = []
    models_called: list[str] = []

    def stub_transport(
        model_name: str,
        user_prompt: str,
        system_instruction: str,
        temperature: float,
        max_output_tokens: int,
    ) -> GeminiTransportResponse:
        models_called.append(model_name)
        if len(models_called) == 1:
            raise _make_api_error(429, retry_after="3")  # > 1s backoff -> must honor 3s
        raise _make_api_error(503)

    client = GeminiClient(
        settings=test_settings,
        limiter=SlidingWindowRateLimiter(rpm_limit=15, tpm_limit=250_000),
        transport=stub_transport,
        sleeper=lambda s: sleeps.append(s),
        jitter_fn=lambda: 0.1,
        max_retries=3,
        enable_fallback=False,
    )

    with pytest.raises(AppError) as exc_info:
        client.generate_grounded_answer(
            "Explain TCP Tahoe",
            db=db_session,
            user_id=user.id,
            workspace_id=ws_id,
            endpoint="/query",
        )
    assert exc_info.value.code == "GEMINI_RATE_LIMITED"
    assert exc_info.value.status_code == 429

    # 1 initial + 3 retries = 4 attempts; delays: max(1.1, 3.0), 2.1, 4.1
    assert len(models_called) == 4
    assert all(m == "gemini-3.5-flash-lite" for m in models_called)
    assert sleeps[0] == pytest.approx(3.0)
    assert sleeps[1] == pytest.approx(2.1)
    assert sleeps[2] == pytest.approx(4.1)

    logs = db_session.scalars(select(ApiUsageLog).where(ApiUsageLog.user_id == user.id)).all()
    assert len(logs) == 4
    assert logs[0].status_code == 429
    assert logs[1].status_code == 503
    assert all(log.gemini_model == "gemini-3.5-flash-lite" for log in logs)


def test_cache_hit_skips_transport_and_success_records_usage_log(
    test_settings: Settings,
    db_session: Session,
) -> None:
    user = User(
        email="llm_cache@campus.edu",
        full_name="Cache Tester",
        password_hash=hash_password("Password123!"),
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    ws = Workspace(user_id=user.id, name="CN", subject_code="EC701")
    db_session.add(ws)
    db_session.commit()
    db_session.refresh(ws)

    conv = Conversation(workspace_id=ws.id, user_id=user.id, title="Study")
    db_session.add(conv)
    db_session.commit()
    db_session.refresh(conv)

    transport_calls = 0

    def stub_transport(
        model_name: str,
        user_prompt: str,
        system_instruction: str,
        temperature: float,
        max_output_tokens: int,
    ) -> GeminiTransportResponse:
        nonlocal transport_calls
        transport_calls += 1
        return GeminiTransportResponse(
            text="TCP uses slow start [1].",
            prompt_tokens=142,
            completion_tokens=18,
        )

    client = GeminiClient(
        settings=test_settings,
        limiter=SlidingWindowRateLimiter(rpm_limit=15, tpm_limit=250_000),
        transport=stub_transport,
    )
    cache_key = compute_query_cache_key(ws.id, ["doc1:shaA"], "Explain slow start")

    # 1. Cold call -> hits stubbed Gemini + writes ApiUsageLog row
    res1 = client.generate_grounded_answer(
        "Explain slow start",
        db=db_session,
        user_id=user.id,
        workspace_id=ws.id,
        endpoint="/query",
        cache_key=cache_key,
    )
    assert res1.cached is False
    assert res1.model_name == "gemini-3.5-flash-lite"
    assert res1.prompt_tokens == 142
    assert res1.completion_tokens == 18
    assert transport_calls == 1

    logs = db_session.scalars(select(ApiUsageLog).where(ApiUsageLog.user_id == user.id)).all()
    assert len(logs) == 1
    assert logs[0].status_code == 200
    assert logs[0].prompt_tokens == 142
    assert logs[0].completion_tokens == 18

    # Persist assistant message with query_cache_key
    db_session.add(
        Message(
            conversation_id=conv.id,
            role="assistant",
            input_mode="text",
            content=res1.text,
            query_cache_key=cache_key,
            citations_json=[{"index": 1, "document_id": "d1", "file_name": "a.pdf", "page_number": 1, "chunk_id": "c1", "excerpt": "...", "score": 0.8}],
            insufficient_evidence=False,
            cached=False,
            model_name=res1.model_name,
            prompt_tokens=142,
            completion_tokens=18,
        )
    )
    db_session.commit()

    # 2. Warm call with same cache_key -> returns cached WITHOUT calling transport or adding usage log
    res2 = client.generate_grounded_answer(
        "Explain slow start",
        db=db_session,
        user_id=user.id,
        workspace_id=ws.id,
        endpoint="/query",
        cache_key=cache_key,
    )
    assert res2.cached is True
    assert res2.text == "TCP uses slow start [1]."
    assert len(res2.citations_json or []) == 1
    assert transport_calls == 1
    assert len(db_session.scalars(select(ApiUsageLog).where(ApiUsageLog.user_id == user.id)).all()) == 1


def test_fallback_model_succeeds_after_primary_429_exhaustion(
    test_settings: Settings,
    db_session: Session,
) -> None:
    user = User(
        email="llm_fallback@campus.edu",
        full_name="Fallback Tester",
        password_hash=hash_password("Password123!"),
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    ws_id = uuid.uuid4()

    models_called: list[str] = []

    def stub_transport(
        model_name: str,
        user_prompt: str,
        system_instruction: str,
        temperature: float,
        max_output_tokens: int,
    ) -> GeminiTransportResponse:
        models_called.append(model_name)
        if model_name == test_settings.GEMINI_MODEL:
            raise _make_api_error(429)
        return GeminiTransportResponse(
            text="Fallback model grounded response [1].",
            prompt_tokens=95,
            completion_tokens=12,
        )

    client = GeminiClient(
        settings=test_settings,
        limiter=SlidingWindowRateLimiter(rpm_limit=15, tpm_limit=250_000),
        transport=stub_transport,
        sleeper=lambda _: None,
        jitter_fn=lambda: 0.0,
        max_retries=2,
        enable_fallback=True,
    )

    res = client.generate_grounded_answer(
        "Explain slow start",
        db=db_session,
        user_id=user.id,
        workspace_id=ws_id,
        endpoint="/query",
    )
    assert res.cached is False
    assert res.model_name == test_settings.GEMINI_FALLBACK_MODEL == "gemini-3.1-flash-lite"
    assert res.text == "Fallback model grounded response [1]."
    assert models_called == [
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
    ]

    logs = db_session.scalars(select(ApiUsageLog).where(ApiUsageLog.user_id == user.id)).all()
    assert [log.status_code for log in logs] == [429, 429, 429, 200]
    assert logs[-1].gemini_model == "gemini-3.1-flash-lite"


def test_google_genai_transport_raises_upstream_error_on_empty_text(
    test_settings: Settings,
    db_session: Session,
) -> None:
    class _EmptyResponse:
        text = None
        usage_metadata = None

    class _FakeModels:
        def generate_content(self, **_kwargs):
            return _EmptyResponse()

    class _FakeGenAIClient:
        models = _FakeModels()

    transport = GoogleGenAITransport.__new__(GoogleGenAITransport)
    transport._client = _FakeGenAIClient()  # type: ignore[attr-defined]

    user = User(
        email="llm_empty@campus.edu",
        full_name="Empty Tester",
        password_hash=hash_password("Password123!"),
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    client = GeminiClient(
        settings=test_settings,
        limiter=SlidingWindowRateLimiter(rpm_limit=15, tpm_limit=250_000),
        transport=transport,
    )
    with pytest.raises(AppError) as err:
        client.generate_grounded_answer(
            "Explain slow start",
            db=db_session,
            user_id=user.id,
            workspace_id=uuid.uuid4(),
            endpoint="/query",
        )
    assert err.value.code == "GEMINI_UPSTREAM_ERROR"
    assert err.value.status_code == 502
    logs = db_session.scalars(select(ApiUsageLog).where(ApiUsageLog.user_id == user.id)).all()
    assert len(logs) == 1
    assert logs[0].status_code == 502
