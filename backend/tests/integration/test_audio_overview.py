"""Integration tests for T2 POST /workspaces/{wid}/messages/{mid}/audio-overview."""

from __future__ import annotations

import uuid
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.media import get_audio_llm_client, get_piper_tts_service
from app.core.config import Settings, get_settings
from app.core.security import create_access_token, hash_password
from app.db.models import Conversation, MediaArtifact, Message, User, Workspace
from app.db.session import get_db
from app.main import create_app
from app.services.audio_service import PiperTtsService
from app.services.llm_service import (
    GeminiClient,
    GeminiTransportResponse,
    SlidingWindowRateLimiter,
)
from tests.unit.test_audio_service import _make_stub_piper_binary


def _setup_user_ws_msg(db: Session, email: str) -> tuple[User, Workspace, Message]:
    user = User(email=email, full_name="Audio Tester", password_hash=hash_password("Pass123!"))
    db.add(user)
    db.commit()
    ws = Workspace(user_id=user.id, name="CS302 Networks", subject_code="CS302")
    db.add(ws)
    db.commit()
    conv = Conversation(workspace_id=ws.id, user_id=user.id, title="TCP Overview")
    db.add(conv)
    db.commit()
    msg = Message(
        conversation_id=conv.id,
        role="assistant",
        input_mode="text",
        content="TCP slow start doubles cwnd per RTT [1] while AIMD cuts cwnd on loss [2].",
        citations_json=[
            {
                "index": 1,
                "document_id": str(uuid.uuid4()),
                "file_name": "Unit3_TCP.pdf",
                "page_number": 2,
                "chunk_id": "c1",
                "excerpt": "TCP slow start doubles congestion window.",
                "score": 0.88,
            },
            {
                "index": 2,
                "document_id": str(uuid.uuid4()),
                "file_name": "Lecture06_CongestionControl.pdf",
                "page_number": 4,
                "chunk_id": "c2",
                "excerpt": "AIMD halves congestion window on packet loss.",
                "score": 0.81,
            },
        ],
        insufficient_evidence=False,
        cached=False,
    )
    db.add(msg)
    db.commit()
    return user, ws, msg


def test_audio_overview_lifecycle_caching_and_wav_synthesis(
    tmp_path: Path, test_settings: Settings, db_session: Session
) -> None:
    shim, model, _ = _make_stub_piper_binary(tmp_path / "piper", mode="ok")
    cfg = test_settings.model_copy(
        update={"PIPER_BIN_PATH": str(shim), "PIPER_VOICE_MODEL_PATH": str(model)}
    )
    user, ws, msg = _setup_user_ws_msg(db_session, "audio_ok@campus.edu")

    gemini_calls: list[str] = []

    def _stub_transport(model_name, user_prompt, system_instruction, temperature, max_output_tokens):
        gemini_calls.append(user_prompt)
        return GeminiTransportResponse(
            text="TCP **Slow Start** [1] doubles the congestion window per round trip, while AIMD halves it after loss [2].",
            prompt_tokens=80,
            completion_tokens=22,
        )

    app = create_app(settings_override=cfg)
    app.dependency_overrides[get_db] = lambda: db_session
    app.dependency_overrides[get_settings] = lambda: cfg
    app.dependency_overrides[get_audio_llm_client] = lambda: GeminiClient(
        cfg,
        limiter=SlidingWindowRateLimiter(15, 250000),
        transport=_stub_transport,
        max_retries=0,
    )
    app.dependency_overrides[get_piper_tts_service] = lambda: PiperTtsService(cfg)

    headers = {"Authorization": f"Bearer {create_access_token(str(user.id), cfg)}"}
    with TestClient(app) as tc:
        r1 = tc.post(
            f"/api/v1/workspaces/{ws.id}/messages/{msg.id}/audio-overview",
            headers=headers,
        )
        assert r1.status_code == 200, r1.text
        b1 = r1.json()
        assert b1["cached"] is False
        assert b1["message_id"] == str(msg.id)
        assert b1["source_count"] == 2
        assert "[1]" not in b1["script_text"]
        assert "[2]" not in b1["script_text"]
        assert len(gemini_calls) == 1

        # BackgroundTask completes within TestClient context before returning
        art = db_session.get(MediaArtifact, uuid.UUID(b1["artifact_id"]))
        assert art is not None
        assert art.artifact_type == "audio_overview"
        assert art.status == "ready"
        assert art.pipeline_step == "done"
        assert art.duration_seconds >= 1
        assert art.file_path is not None and Path(art.file_path).is_file()
        assert len(art.citations_json) == 2

        # Second call returns cached ready artifact without re-invoking Gemini
        r2 = tc.post(
            f"/api/v1/workspaces/{ws.id}/messages/{msg.id}/audio-overview",
            headers=headers,
        )
        assert r2.status_code == 200
        b2 = r2.json()
        assert b2["cached"] is True
        assert b2["artifact_id"] == b1["artifact_id"]
        assert len(gemini_calls) == 1


def test_audio_overview_isolation_and_failure_path(
    tmp_path: Path, test_settings: Settings, db_session: Session
) -> None:
    shim_fail, model_fail, _ = _make_stub_piper_binary(tmp_path / "piper_fail", mode="fail")
    cfg = test_settings.model_copy(
        update={"PIPER_BIN_PATH": str(shim_fail), "PIPER_VOICE_MODEL_PATH": str(model_fail)}
    )
    owner, ws_a, msg_a = _setup_user_ws_msg(db_session, "owner_iso@campus.edu")
    other = User(email="other_iso@campus.edu", full_name="Other", password_hash=hash_password("Pass123!"))
    db_session.add(other)
    db_session.commit()
    ws_b = Workspace(user_id=owner.id, name="Other WS", subject_code="CS999")
    db_session.add(ws_b)
    db_session.commit()

    def _stub_transport(model_name, user_prompt, system_instruction, temperature, max_output_tokens):
        return GeminiTransportResponse(
            text="Audio summary script without citations.",
            prompt_tokens=40,
            completion_tokens=10,
        )

    app = create_app(settings_override=cfg)
    app.dependency_overrides[get_db] = lambda: db_session
    app.dependency_overrides[get_settings] = lambda: cfg
    app.dependency_overrides[get_audio_llm_client] = lambda: GeminiClient(
        cfg,
        limiter=SlidingWindowRateLimiter(15, 250000),
        transport=_stub_transport,
        max_retries=0,
    )
    app.dependency_overrides[get_piper_tts_service] = lambda: PiperTtsService(cfg)

    owner_hdr = {"Authorization": f"Bearer {create_access_token(str(owner.id), cfg)}"}
    other_hdr = {"Authorization": f"Bearer {create_access_token(str(other.id), cfg)}"}

    with TestClient(app) as tc:
        # Cross-user access -> 404
        r_cross_user = tc.post(
            f"/api/v1/workspaces/{ws_a.id}/messages/{msg_a.id}/audio-overview",
            headers=other_hdr,
        )
        assert r_cross_user.status_code == 404

        # Cross-workspace access -> 404
        r_cross_ws = tc.post(
            f"/api/v1/workspaces/{ws_b.id}/messages/{msg_a.id}/audio-overview",
            headers=owner_hdr,
        )
        assert r_cross_ws.status_code == 404

        # Piper failure path -> transitions MediaArtifact to failed with no WAV on disk
        r_fail = tc.post(
            f"/api/v1/workspaces/{ws_a.id}/messages/{msg_a.id}/audio-overview",
            headers=owner_hdr,
        )
        assert r_fail.status_code == 200
        art_id = uuid.UUID(r_fail.json()["artifact_id"])
        art = db_session.scalar(select(MediaArtifact).where(MediaArtifact.id == art_id))
        assert art is not None
        assert art.status == "failed"
        assert art.file_path is None
        assert art.error_message is not None and "failed" in art.error_message.lower()
