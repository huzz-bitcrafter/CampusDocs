"""Integration tests for T4 explainer video routes, polling, isolation, and token-authed streaming."""

from __future__ import annotations

import json
import subprocess
import uuid
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.v1.media import get_explainer_video_service
from app.core.config import Settings, get_settings
from app.core.security import create_access_token, hash_password
from app.db.models import Conversation, Document, MediaArtifact, Message, User, Workspace
from app.db.session import get_db
from app.main import create_app
from app.services.audio_service import PiperTtsService
from app.services.llm_service import (
    GeminiClient,
    GeminiTransportResponse,
    SlidingWindowRateLimiter,
)
from app.services.vector_service import VectorService
from app.services.video_service import ExplainerVideoService
from tests.unit.test_audio_service import _make_stub_piper_binary


class _FixedVideoEmb:
    def embed_query(self, _text: str) -> list[float]:
        return [1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]


def test_explainer_video_routes_lifecycle_polling_streaming_and_isolation(
    tmp_path: Path, test_settings: Settings, db_session: Session
) -> None:
    shim, model, _ = _make_stub_piper_binary(tmp_path / "piper", mode="ok")
    cfg = test_settings.model_copy(
        update={"PIPER_BIN_PATH": str(shim), "PIPER_VOICE_MODEL_PATH": str(model)}
    )

    owner = User(email="media_owner@campus.edu", full_name="Owner", password_hash=hash_password("Pass123!"))
    other = User(email="media_other@campus.edu", full_name="Other", password_hash=hash_password("Pass123!"))
    db_session.add_all([owner, other])
    db_session.commit()

    ws = Workspace(user_id=owner.id, name="DSP Workspace", subject_code="EC501")
    db_session.add(ws)
    db_session.commit()

    conv = Conversation(workspace_id=ws.id, user_id=owner.id, title="FFT Basics")
    db_session.add(conv)
    db_session.commit()
    msg = Message(
        conversation_id=conv.id,
        role="assistant",
        input_mode="text",
        content="FFT computes the DFT in O(N log N) operations [1].",
        citations_json=[],
        insufficient_evidence=False,
        cached=False,
    )
    db_session.add(msg)
    db_session.commit()

    doc = Document(
        workspace_id=ws.id,
        original_filename="EC501_DSP_FFT_Filters.pdf",
        stored_path=str(tmp_path / "fft.pdf"),
        sha256_hash="c" * 64,
        file_size_bytes=200,
        page_count=2,
        chunk_count=1,
        status="ready",
        is_selected=False,
    )
    db_session.add(doc)
    db_session.commit()

    vec = VectorService(persist_dir=cfg.chroma_root)
    vec.upsert_chunks(
        ids=[f"{doc.id}_p1_c0"],
        documents=["Radix-2 Cooley-Tukey FFT reduces DFT complexity from O(N^2) to O(N log N)."],
        embeddings=[[1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]],
        metadatas=[
            {
                "workspace_id": str(ws.id),
                "document_id": str(doc.id),
                "file_name": doc.original_filename,
                "page_number": 1,
                "chunk_id": f"{doc.id}_p1_c0",
                "chunk_index": 0,
                "char_start": 0,
                "char_end": 72,
            }
        ],
    )

    storyboard_json = {
        "slides": [
            {
                "title": "Radix-2 FFT",
                "bullets": ["Divide-and-conquer DFT", "O(N log N) complexity [1]"],
                "caption": "FFT cuts butterfly arithmetic.",
                "narration_text": "The Cooley-Tukey FFT lowers DFT cost to N log N [1].",
                "citation_refs": [1],
            },
            {
                "title": "Butterfly Stages",
                "bullets": ["Bit-reversed input", "Log2 N stages"],
                "caption": "Combine even and odd DFT halves.",
                "narration_text": "Each butterfly stage combines even and odd frequency bins [1].",
                "citation_refs": [1],
            },
            {
                "title": "Filter Efficiency",
                "bullets": ["Fast convolution", "Frequency-domain multiplication"],
                "caption": "Large FIR filters use FFT overlap-add.",
                "narration_text": "Frequency-domain multiplication speeds long FIR filtering [1].",
                "citation_refs": [1],
            },
        ]
    }

    fake_mp4 = b"\x00\x00\x00\x18ftypmp42" + b"CAMPUSDOCS_MP4_BYTES_" * 4

    def _stub_gemini(model_name, user_prompt, system_instruction, temperature, max_output_tokens):
        return GeminiTransportResponse(
            text=json.dumps(storyboard_json),
            prompt_tokens=90,
            completion_tokens=110,
        )

    def _stub_ffmpeg(cmd, **kwargs):
        out_path = Path(cmd[-1])
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(fake_mp4)
        return subprocess.CompletedProcess(args=cmd, returncode=0, stdout=b"", stderr=b"")

    video_svc = ExplainerVideoService(
        settings=cfg,
        embedding_service=_FixedVideoEmb(),  # type: ignore[arg-type]
        vector_service=vec,
        llm_client=GeminiClient(
            cfg,
            limiter=SlidingWindowRateLimiter(15, 250000),
            transport=_stub_gemini,
            max_retries=0,
        ),
        tts_service=PiperTtsService(cfg),
        ffmpeg_runner=_stub_ffmpeg,
        ffmpeg_bin="ffmpeg-stub",
    )

    app = create_app(settings_override=cfg)
    app.dependency_overrides[get_db] = lambda: db_session
    app.dependency_overrides[get_settings] = lambda: cfg
    app.dependency_overrides[get_explainer_video_service] = lambda: video_svc

    owner_tok = create_access_token(str(owner.id), cfg)
    other_tok = create_access_token(str(other.id), cfg)
    owner_hdr = {"Authorization": f"Bearer {owner_tok}"}
    other_hdr = {"Authorization": f"Bearer {other_tok}"}

    with TestClient(app) as tc:
        # 1. No active selected sources -> 400 NO_ACTIVE_SOURCES
        r_no_src = tc.post(
            f"/api/v1/workspaces/{ws.id}/explainer-videos",
            headers=owner_hdr,
            json={"topic": "Cooley-Tukey FFT", "message_id": str(msg.id)},
        )
        assert r_no_src.status_code == 400
        assert r_no_src.json()["error"]["code"] == "NO_ACTIVE_SOURCES"

        # Enable source and create explainer video (202 Accepted, C2 body {topic, message_id})
        doc.is_selected = True
        db_session.add(doc)
        db_session.commit()

        r_create = tc.post(
            f"/api/v1/workspaces/{ws.id}/explainer-videos",
            headers=owner_hdr,
            json={"topic": "Cooley-Tukey FFT", "message_id": str(msg.id)},
        )
        assert r_create.status_code == 202, r_create.text
        created = r_create.json()
        aid = created["id"]
        assert created["status"] == "pending"
        assert created["message_id"] == str(msg.id)

        # 2. Poll GET /media/{aid} -> ready with storyboard + download_url
        r_poll = tc.get(f"/api/v1/workspaces/{ws.id}/media/{aid}", headers=owner_hdr)
        assert r_poll.status_code == 200
        polled = r_poll.json()
        assert polled["status"] == "ready"
        assert polled["pipeline_step"] == "done"
        assert len(polled["storyboard"]) == 4
        assert polled["storyboard"][-1]["is_attribution_slide"] is True
        assert polled["download_url"] == f"/api/v1/workspaces/{ws.id}/media/{aid}/download"

        # 3. List GET /media includes the new artifact
        r_list = tc.get(f"/api/v1/workspaces/{ws.id}/media", headers=owner_hdr)
        assert r_list.status_code == 200
        assert any(item["id"] == aid for item in r_list.json())

        # 4. Token-authed download (?access_token=) + Content-Disposition attachment + Range 206 streaming
        r_dl = tc.get(f"/api/v1/workspaces/{ws.id}/media/{aid}/download?access_token={owner_tok}")
        assert r_dl.status_code == 200
        assert "attachment;" in r_dl.headers.get("content-disposition", "")
        assert r_dl.headers.get("accept-ranges") == "bytes"
        assert r_dl.content == fake_mp4

        r_range = tc.get(
            f"/api/v1/workspaces/{ws.id}/media/{aid}/download?access_token={owner_tok}",
            headers={"Range": "bytes=0-11"},
        )
        assert r_range.status_code == 206
        assert r_range.content == fake_mp4[:12]
        assert r_range.headers.get("content-range", "").startswith("bytes 0-11/")

        # 5. Auth & Ownership isolation checks: 401 unauth, 403 cross-user, 404 missing artifact
        assert tc.get(f"/api/v1/workspaces/{ws.id}/media/{aid}/download").status_code == 401
        assert tc.get(f"/api/v1/workspaces/{ws.id}/media/{aid}", headers=other_hdr).status_code == 403
        assert (
            tc.get(f"/api/v1/workspaces/{ws.id}/media/{aid}/download?access_token={other_tok}").status_code
            == 403
        )
        assert tc.get(f"/api/v1/workspaces/{ws.id}/media/{uuid.uuid4()}", headers=owner_hdr).status_code == 404
