"""Run the live-mode browser regression with real local Piper and isolated fixtures.

From the repository root, install playwright-core for Node (or set NODE_PATH),
configure Piper in .env, then run this with the backend environment and a browser
argument such as chrome, msedge or firefox. No production data or LLM calls.
"""

import argparse
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from unittest.mock import Mock

import uvicorn
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
PORT = 18762


def run(directory: Path, browser: str) -> None:
    os.environ.update(
        DATABASE_URL="sqlite:///" + (directory / "probe.sqlite").as_posix(),
        JWT_SECRET_KEY=secrets.token_hex(32),
        GEMINI_API_KEY="local-fixture",
        STORAGE_DIR=str(directory / "storage"),
        CHROMA_PERSIST_DIR=str(directory / "chroma"),
        HF_HUB_OFFLINE="1",
    )
    from app.core.config import get_settings
    from app.db.base import Base
    from app.db.models import Document, DocumentPage, Workspace
    from app.db.session import get_session_factory
    from app.main import app
    from app.services.workspace_audio import WorkspaceAudioService, get_workspace_audio_service
    from app.services.audio_service import piper_voices
    from app.api.v1.media import get_audio_llm_client
    from app.services.llm_service import GeminiClient, GeminiTransportResponse, SlidingWindowRateLimiter
    from tests.integration.test_audio_overview import _setup_user_ws_msg

    cfg = get_settings()
    assert cfg.DATABASE_URL.startswith("sqlite:") and cfg.storage_root.parent == directory
    assert piper_voices(cfg), "Configure the local Piper executable, model and JSON first."
    live = directory / "live"
    host = f"http://127.0.0.1:{PORT}"
    subprocess.run(
        [shutil.which("npm.cmd" if os.name == "nt" else "npm"), "run", "build", "--", "--outDir", str(live)],
        env={**os.environ, "VITE_API_BASE_URL": host + "/api/v1", "VITE_USE_MOCK_API": "false"},
        cwd=ROOT / "frontend", check=True,
    )
    with get_session_factory()() as db:
        engine = db.get_bind()
        Base.metadata.create_all(engine)
        user, ws, _ = _setup_user_ws_msg(db, "audio-probe@campus.edu")
        db.add(Workspace(user_id=user.id, name="Other course", subject_code="EL101"))
        doc = Document(
            workspace_id=ws.id, original_filename="Unit3_TCP.pdf", stored_path="fixture.pdf",
            sha256_hash="a" * 64, file_size_bytes=100, page_count=2, status="ready",
            is_selected=True, chunk_count=1, indexing_progress=100,
        )
        doc.pages.append(DocumentPage(page_number=1, cleaned_text="TCP slow start."))
        db.add(doc)
        db.commit()
        hit = dict(
            workspace_id=str(ws.id), document_id=str(doc.id), similarity=0.9,
            file_name=doc.original_filename, page_number=2, chunk_id="c1",
            excerpt="TCP slow start doubles the congestion window each round trip.",
        )

    response = GeminiTransportResponse(
        text="In slow start, the sender roughly doubles the congestion window each round trip [1]. "
             "After packet loss, the sender can reduce its window to ease congestion [1].",
        prompt_tokens=80, completion_tokens=28,
    )
    client = GeminiClient(
        cfg, limiter=SlidingWindowRateLimiter(), transport=Mock(return_value=response), max_retries=0,
    )
    app.dependency_overrides[get_audio_llm_client] = lambda: client
    embedding, vectors = Mock(), Mock()
    vectors.query_workspace.return_value = [hit]
    embedding.embed_query.return_value = [1.0]
    app.dependency_overrides[get_workspace_audio_service] = lambda: WorkspaceAudioService(
        cfg, embedding, vectors, client
    )
    # Serve the SPA entrypoint on hard reloads, as Vite and the production host must.
    @app.get("/learn/{page_id}", include_in_schema=False)
    @app.get("/files", include_in_schema=False)
    def frontend_entry() -> FileResponse:
        return FileResponse(live / "index.html")

    app.mount("/", StaticFiles(directory=str(live), html=True), name="frontend")
    server = uvicorn.Server(uvicorn.Config(
        app, host="127.0.0.1", port=PORT, log_level="warning", access_log=False, lifespan="off",
    ))
    worker = threading.Thread(target=server.run, daemon=True)
    worker.start()
    try:
        for _ in range(100):
            if server.started:
                break
            time.sleep(0.05)
        assert server.started, "Could not start the isolated API"
        subprocess.run(
            ["node", str(ROOT / "scripts" / "check_audio_browser.cjs"), browser, host],
            check=True, timeout=150,
        )
    finally:
        server.should_exit = True
        worker.join(timeout=10)
        engine.dispose()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("browser", choices=["chrome", "msedge", "firefox"], default="chrome", nargs="?")
    with tempfile.TemporaryDirectory(prefix="campusdocs-audio-") as temp:
        run(Path(temp), parser.parse_args().browser)
