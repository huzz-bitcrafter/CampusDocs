"""Unit tests for ExplainerVideoService (storyboard citation check, Pillow PNG, stubbed Piper/FFmpeg)."""

from __future__ import annotations

import json
import subprocess
import uuid
from pathlib import Path

from PIL import Image
import pytest
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import AppError
from app.core.security import hash_password
from app.db.models import Document, MediaArtifact, User, Workspace
from app.services.audio_service import PiperTtsService
from app.services.llm_service import (
    GeminiClient,
    GeminiTransportResponse,
    SlidingWindowRateLimiter,
)
from app.services.vector_service import VectorService
from app.services.video_service import (
    SLIDE_HEIGHT,
    SLIDE_WIDTH,
    ExplainerVideoService,
    render_slide_png,
    validate_and_normalize_storyboard,
)
from tests.unit.test_audio_service import _make_stub_piper_binary


class _UnitVecEmb:
    def embed_query(self, _text: str) -> list[float]:
        return [1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]


def _seed_workspace_with_doc(tmp_path: Path, db: Session) -> tuple[User, Workspace, Document, VectorService]:
    user = User(email="vid_unit@campus.edu", full_name="Vid Unit", password_hash=hash_password("Pass123!"))
    db.add(user)
    db.commit()
    ws = Workspace(user_id=user.id, name="OS Deadlocks", subject_code="CS306")
    db.add(ws)
    db.commit()
    doc = Document(
        workspace_id=ws.id,
        original_filename="Unit4_Deadlocks_Bankers.pdf",
        stored_path=str(tmp_path / "Unit4_Deadlocks_Bankers.pdf"),
        sha256_hash="b" * 64,
        file_size_bytes=512,
        page_count=4,
        chunk_count=2,
        status="ready",
        is_selected=True,
    )
    db.add(doc)
    db.commit()

    vec = VectorService(persist_dir=tmp_path / "chroma", collection_name="test_video_svc")
    vec.upsert_chunks(
        ids=[f"{doc.id}_p1_c0", f"{doc.id}_p2_c0"],
        documents=[
            "The four Coffman deadlock conditions are mutual exclusion, hold and wait, no preemption, and circular wait.",
            "Banker's algorithm checks whether granting a request preserves a safe execution sequence.",
        ],
        embeddings=[
            [1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
            [0.95, 0.31, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
        ],
        metadatas=[
            {
                "workspace_id": str(ws.id),
                "document_id": str(doc.id),
                "file_name": doc.original_filename,
                "page_number": 1,
                "chunk_id": f"{doc.id}_p1_c0",
                "chunk_index": 0,
                "char_start": 0,
                "char_end": 108,
            },
            {
                "workspace_id": str(ws.id),
                "document_id": str(doc.id),
                "file_name": doc.original_filename,
                "page_number": 2,
                "chunk_id": f"{doc.id}_p2_c0",
                "chunk_index": 0,
                "char_start": 0,
                "char_end": 88,
            },
        ],
    )
    return user, ws, doc, vec


def test_storyboard_citation_validation_strips_fabricated_refs_and_appends_attribution(tmp_path: Path) -> None:
    chunks = [
        {
            "document_id": "doc-1",
            "file_name": "Unit4_Deadlocks_Bankers.pdf",
            "page_number": 2,
            "chunk_id": "doc-1_p2_c0",
            "excerpt": "Banker's safety algorithm checks safe state.",
            "score": 0.89,
        }
    ]
    raw_slides = [
        {
            "title": "Banker's Algorithm",
            "bullets": ["Maintains safe state before allocation [1]"],
            "caption": "Safety check prevents deadlock.",
            "narration_text": "Banker's algorithm verifies safety [1] ignoring bogus [9].",
            "citation_refs": [1, 9],
        }
    ]
    slides, citations = validate_and_normalize_storyboard(raw_slides, chunks, "Banker's Algorithm")
    assert len(slides) == 2  # 1 content + 1 Source Attribution slide
    assert slides[0]["cited_sources"] == [{"file_name": "Unit4_Deadlocks_Bankers.pdf", "page_number": 2}]
    assert "[9]" not in slides[0]["narration_script"]
    assert "[1]" not in slides[0]["narration_script"]
    assert slides[-1]["is_attribution_slide"] is True
    assert slides[-1]["title"] == "Source Attribution"
    assert len(citations) == 1 and citations[0]["page_number"] == 2

    png = render_slide_png(slides[-1], len(slides), tmp_path / "attr.png")
    with Image.open(png) as im:
        assert im.size == (SLIDE_WIDTH, SLIDE_HEIGHT)


def test_explainer_video_service_ready_and_failure_atomic_lifecycle(
    tmp_path: Path, test_settings: Settings, db_session: Session
) -> None:
    shim, model, _ = _make_stub_piper_binary(tmp_path / "piper", mode="ok")
    cfg = test_settings.model_copy(
        update={"PIPER_BIN_PATH": str(shim), "PIPER_VOICE_MODEL_PATH": str(model)}
    )
    user, ws, _doc, vec = _seed_workspace_with_doc(tmp_path, db_session)

    storyboard_payload = {
        "slides": [
            {
                "title": "Coffman Conditions",
                "subtitle": "Four necessary prerequisites",
                "bullets": ["Mutual exclusion", "Hold and wait", "Circular wait"],
                "caption": "All four must hold for deadlock.",
                "narration_text": "Deadlock arises when all four Coffman conditions hold simultaneously [1].",
                "citation_refs": [1],
            },
            {
                "title": "Banker's Algorithm",
                "subtitle": "Deadlock avoidance",
                "bullets": ["Simulates allocation", "Verifies safe sequence"],
                "caption": "Requests leaving unsafe states are deferred.",
                "narration_text": "Banker's algorithm tests whether a request keeps a safe sequence [2].",
                "citation_refs": [2],
            },
            {
                "title": "Safe vs Unsafe States",
                "bullets": ["Safe guarantees completion", "Unsafe risks deadlock"],
                "caption": "Avoidance prevents circular wait.",
                "narration_text": "Remaining in a safe state prevents deadlock without killing jobs [2].",
                "citation_refs": [2],
            },
        ]
    }

    def _stub_gemini(model_name, user_prompt, system_instruction, temperature, max_output_tokens):
        return GeminiTransportResponse(
            text=json.dumps(storyboard_payload),
            prompt_tokens=120,
            completion_tokens=160,
        )

    ffmpeg_cmds: list[list[str]] = []

    def _stub_ffmpeg_ok(cmd, **kwargs):
        ffmpeg_cmds.append(list(cmd))
        out_path = Path(cmd[-1])
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(b"\x00\x00\x00\x18ftypmp42" + b"0" * 64)
        return subprocess.CompletedProcess(args=cmd, returncode=0, stdout=b"", stderr=b"")

    art = MediaArtifact(
        id=uuid.uuid4(),
        workspace_id=ws.id,
        message_id=None,
        artifact_type="explainer_video",
        topic="Coffman Conditions & Banker's Algorithm",
        status="pending",
        pipeline_step="storyboard",
    )
    db_session.add(art)
    db_session.commit()

    svc = ExplainerVideoService(
        settings=cfg,
        embedding_service=_UnitVecEmb(),  # type: ignore[arg-type]
        vector_service=vec,
        llm_client=GeminiClient(
            cfg,
            limiter=SlidingWindowRateLimiter(15, 250000),
            transport=_stub_gemini,
            max_retries=0,
        ),
        tts_service=PiperTtsService(cfg),
        ffmpeg_runner=_stub_ffmpeg_ok,
        ffmpeg_bin="ffmpeg-stub",
    )
    res = svc.run_for_artifact(db_session, artifact=art, user_id=user.id)
    assert res.mp4_path.is_file()
    assert len(res.slides) == 4  # 3 content + 1 Source Attribution
    assert res.slides[-1]["is_attribution_slide"] is True
    assert art.status == "ready"
    assert art.pipeline_step == "done"
    assert len(ffmpeg_cmds) == 5  # 4 segment muxes + 1 concat

    # Failure path: FFmpeg error must mark failed and never produce partial-ready artifact
    art_fail = MediaArtifact(
        id=uuid.uuid4(),
        workspace_id=ws.id,
        message_id=None,
        artifact_type="explainer_video",
        topic="Coffman Conditions",
        status="pending",
        pipeline_step="storyboard",
    )
    db_session.add(art_fail)
    db_session.commit()

    def _stub_ffmpeg_fail(cmd, **kwargs):
        raise subprocess.CalledProcessError(returncode=1, cmd=cmd, stderr=b"mux failure")

    svc_fail = ExplainerVideoService(
        settings=cfg,
        embedding_service=_UnitVecEmb(),  # type: ignore[arg-type]
        vector_service=vec,
        llm_client=svc.llm_client,
        tts_service=PiperTtsService(cfg),
        ffmpeg_runner=_stub_ffmpeg_fail,
        ffmpeg_bin="ffmpeg-stub",
    )
    with pytest.raises(AppError) as fail_err:
        svc_fail.run_for_artifact(db_session, artifact=art_fail, user_id=user.id)
    assert fail_err.value.code == "VIDEO_FFMPEG_FAILED"
    assert art_fail.status == "failed"
    assert art_fail.file_path is None
