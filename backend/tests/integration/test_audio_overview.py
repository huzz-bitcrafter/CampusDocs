"""Integration tests for T2 POST /workspaces/{wid}/messages/{mid}/audio-overview."""

from __future__ import annotations

import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from threading import Barrier
from unittest.mock import Mock

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.media import get_audio_llm_client, get_piper_tts_service
from app.core.config import Settings, get_settings
from app.core.security import create_access_token, hash_password
from app.db.models import Conversation, MediaArtifact, Message, User, Workspace
from app.db.session import get_db
from app.main import create_app
from app.services.audio_service import PiperTtsService, prepare_recording, select_voice
from app.services.workspace_audio import get_workspace_audio_service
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
    second = model.with_name('en_US-ryan-medium.onnx')
    second.write_bytes(b"second-model")
    Path(f"{second}.json").write_text("{}", encoding="utf-8")
    cfg = test_settings.model_copy(update={
        "PIPER_BIN_PATH": str(shim),
        "PIPER_VOICE_MODEL_PATH": str(model),
        "PIPER_EXTRA_VOICES": {second.stem: str(second)},
    })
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
        base = f"/api/v1/workspaces/{ws.id}"
        endpoint = f"{base}/messages/{msg.id}/audio-overview"
        voices = tc.get(f"{base}/audio-voices", headers=headers).json()
        assert voices["default_voice_id"] == model.stem
        assert [v["id"] for v in voices["voices"]] == [model.stem, second.stem]
        assert str(tmp_path) not in str(voices)
        assert tc.post(endpoint, params={"voice_id": str(second)}, headers=headers).status_code == 422
        r1 = tc.post(
            f"/api/v1/workspaces/{ws.id}/messages/{msg.id}/audio-overview",
            headers=headers,
        )
        assert r1.status_code == 200, r1.text
        b1 = r1.json()
        assert b1["status"] == "pending"
        assert b1["voice_id"] == model.stem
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
        assert b2["status"] == "ready"
        media = f"{base}/media/{art.id}"
        assert tc.get(media, headers=headers).json()["voice_version"] == b1["voice_version"]
        url = f"{media}/download"
        assert tc.get(url).status_code == 401
        assert tc.get(url, headers=headers).headers["content-type"] == "audio/wav"
        part = tc.get(url, headers={**headers, "Range": "bytes=0-3"})
        assert part.status_code == 206 and part.content == b"RIFF"
        assert part.headers["cache-control"] == "private, no-store"
        suffix = tc.get(url, headers={**headers, "Range": "bytes=-4"})
        assert suffix.status_code == 206 and suffix.content == Path(art.file_path).read_bytes()[-4:]
        assert tc.get(url, headers={**headers, "Range": "bytes=99999999-"}).status_code == 416

        # Reusing the answer script across voices must still produce separate WAVs.
        second_voice = {"voice_id": second.stem}
        b3 = tc.post(endpoint, params=second_voice, headers=headers).json()
        assert b3["voice_id"] == second.stem and b3["artifact_id"] != b1["artifact_id"]
        assert b3["voice_version"] != b1["voice_version"]
        second.write_bytes(b"replacement-model-with-new-weights")
        b4 = tc.post(endpoint, params=second_voice, headers=headers).json()
        assert b4["voice_version"] != b3["voice_version"]
        assert b4["artifact_id"] != b3["artifact_id"]
        history = f"{base}/conversations/{msg.conversation_id}/messages"
        assert tc.get(history, headers=headers).json()[0]["audio_overview"]["artifact_id"] == b4["artifact_id"]

        # A missing file cannot be restored as playable. Retry regenerates it.
        gone = db_session.get(MediaArtifact, uuid.UUID(b4["artifact_id"]))
        Path(gone.file_path).unlink()
        assert tc.get(f"{base}/media/{gone.id}", headers=headers).json()["status"] == "failed"
        assert tc.get(history, headers=headers).json()[0]["audio_overview"]["artifact_id"] == b3["artifact_id"]
        b5 = tc.post(endpoint, params=second_voice, headers=headers).json()
        assert b5["cached"] is False and b5["artifact_id"] != b4["artifact_id"]
        assert tc.post(endpoint, headers=headers).json()["artifact_id"] == b1["artifact_id"]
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
        history = f"/api/v1/workspaces/{ws_a.id}/conversations/{msg_a.conversation_id}/messages"
        assert tc.get(history, headers=owner_hdr).json()[0]["audio_overview"] is None
        endpoint = f"/api/v1/workspaces/{ws_a.id}/messages/{msg_a.id}/audio-overview"
        retry = tc.post(endpoint, headers=owner_hdr).json()
        assert retry["artifact_id"] != str(art_id) and retry["cached"] is False


def test_workspace_audio_cache_selection_stale_retry_and_authorization(
    tmp_path: Path, test_settings: Settings, db_session: Session
) -> None:
    shim, model, _ = _make_stub_piper_binary(tmp_path / "piper")
    cfg = test_settings.model_copy(
        update={"PIPER_BIN_PATH": str(shim), "PIPER_VOICE_MODEL_PATH": str(model)}
    )
    owner, ws, msg = _setup_user_ws_msg(db_session, "studio@campus.edu")
    outsider, _, _ = _setup_user_ws_msg(db_session, "outsider@campus.edu")
    other_ws = Workspace(user_id=owner.id, name="Other", subject_code="OTHER")
    db_session.add(other_ws)
    db_session.commit()
    owner_headers = {"Authorization": f"Bearer {create_access_token(str(owner.id), cfg)}"}
    other_headers = {"Authorization": f"Bearer {create_access_token(str(outsider.id), cfg)}"}

    class Studio:
        selection = "a"
        scripts = 0

        def cache_key(self, db, user_id, workspace_id, focus):
            assert user_id == owner.id and workspace_id == ws.id
            return self.selection + focus

        def generate(self, db, user_id, workspace_id, focus):
            self.scripts += 1
            if focus == "race":
                self.selection = "changed"
            return "A summary of the active documents.", msg.citations_json

    studio = Studio()
    app = create_app(settings_override=cfg)
    app.dependency_overrides[get_db] = lambda: db_session
    app.dependency_overrides[get_workspace_audio_service] = lambda: studio
    base = f"/api/v1/workspaces/{ws.id}"
    endpoint = f"{base}/audio-overview"
    body = {"focus": "TCP", "voice_id": model.stem}
    with TestClient(app) as client:
        assert client.get(f"{base}/audio-voices", headers=other_headers).status_code == 403
        assert client.post(endpoint, json=body, headers=other_headers).status_code == 403
        assert client.post(endpoint, json={}, headers={}).status_code == 401
        result = client.post(endpoint, json=body, headers=owner_headers).json()
        assert result["message_id"] is None and result["status"] == "pending"
        aid = result["artifact_id"]
        media = f"{base}/media/{aid}"
        assert client.get(media, headers=owner_headers).json()["status"] == "ready"
        assert client.get(f"{media}/download", headers=other_headers).status_code == 403
        cross_ws = f"/api/v1/workspaces/{other_ws.id}/media/{aid}/download"
        assert client.get(cross_ws, headers=owner_headers).status_code == 404

        art = db_session.get(MediaArtifact, uuid.UUID(aid))
        art.status = "generating"
        db_session.commit()
        active = client.post(endpoint, json=body, headers=owner_headers).json()
        assert active["cached"] is True and active["status"] == "generating"
        art.created_at = datetime.now(timezone.utc) - timedelta(hours=1)
        db_session.commit()
        assert client.get(media, headers=owner_headers).json()["status"] == "failed"
        fresh = client.post(endpoint, json=body, headers=owner_headers).json()
        assert fresh["artifact_id"] != aid and studio.scripts == 1
        studio.selection = "b"
        changed = client.post(endpoint, json=body, headers=owner_headers).json()
        assert changed["artifact_id"] != fresh["artifact_id"] and studio.scripts == 2
        assert client.post(endpoint, json={"focus": "race"}, headers=owner_headers).status_code == 409


def test_concurrent_recording_requests_share_pending_job(
    tmp_path: Path, test_settings: Settings, db_session: Session
) -> None:
    shim, model, _ = _make_stub_piper_binary(tmp_path / "piper")
    cfg = test_settings.model_copy(
        update={"PIPER_BIN_PATH": str(shim), "PIPER_VOICE_MODEL_PATH": str(model)}
    )
    voice = select_voice(cfg, None)
    _, workspace, message = _setup_user_ws_msg(db_session, "concurrent@campus.edu")
    engine, wid, mid = db_session.get_bind(), workspace.id, message.id
    generate = Mock(return_value=("An overview.", message.citations_json))
    start = Barrier(2)

    def request():
        with Session(engine, expire_on_commit=False) as db:
            start.wait(timeout=5)
            artifact, reused = prepare_recording(
                db, workspace_id=wid, message_id=mid, topic="TCP", voice=voice,
                source_key="shared", generate=generate,
            )
            return artifact.id, reused

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(request) for _ in range(2)]
        first, second = [future.result(timeout=10) for future in futures]
    assert first[0] == second[0]
    assert first[1] != second[1]
    generate.assert_called_once()
