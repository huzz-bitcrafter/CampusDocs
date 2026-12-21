"""Unit tests for PiperTtsService and /api/v1/health piper availability (stub binary only)."""

from __future__ import annotations

import subprocess
import sys
import wave
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.main import create_app
from app.services.audio_service import (
    PiperTtsService,
    clean_narration_text,
    is_piper_available,
)


def _make_stub_piper_binary(tmp_path: Path, *, mode: str = "ok") -> tuple[Path, Path, Path]:
    tmp_path.mkdir(parents=True, exist_ok=True)
    model_path = tmp_path / "en_US-amy-medium.onnx"
    cfg_path = tmp_path / "en_US-amy-medium.onnx.json"
    model_path.write_bytes(b"stub-onnx")
    cfg_path.write_text('{"audio": {"sample_rate": 22050}}', encoding="utf-8")

    stub_py = tmp_path / "stub_piper.py"
    stub_py.write_text(
        """
import argparse, sys, wave, struct
p = argparse.ArgumentParser()
p.add_argument("--model", required=True)
p.add_argument("--output_file", required=True)
p.add_argument("--config", required=False)
args = p.parse_args()
mode = %r
text = sys.stdin.read().strip()
if mode == "fail":
    sys.stderr.write("stub failure\\n")
    sys.exit(2)
if mode == "bad_wav":
    with open(args.output_file, "wb") as f:
        f.write(b"NOT_A_WAV" * 10)
    sys.exit(0)
if not text:
    sys.exit(3)
sample_rate = 22050
frames = sample_rate // 2  # 0.5s
with wave.open(args.output_file, "wb") as wf:
    wf.setnchannels(1)
    wf.setsampwidth(2)
    wf.setframerate(sample_rate)
    wf.writeframes(b"\\x00\\x00" * frames)
"""
        % mode,
        encoding="utf-8",
    )

    if sys.platform.startswith("win"):
        shim = tmp_path / "stub_piper.cmd"
        shim.write_text(f'@echo off\r\n"{sys.executable}" "{stub_py}" %*\r\n', encoding="utf-8")
    else:
        shim = tmp_path / "stub_piper.sh"
        shim.write_text(f'#!/bin/sh\n"{sys.executable}" "{stub_py}" "$@"\n', encoding="utf-8")
        shim.chmod(0o755)
    return shim, model_path, cfg_path


def test_clean_narration_text_strips_citations_and_markdown() -> None:
    raw = "TCP **Slow Start** [1][2, 3] grows `cwnd` exponentially.\n\n### Summary"
    assert clean_narration_text(raw) == "TCP Slow Start grows cwnd exponentially. Summary"


def test_extra_voice_config_from_dotenv_values() -> None:
    settings = Settings(_env_file=None, PIPER_EXTRA_VOICES='{"amy":"/voices/amy.onnx"}')
    assert settings.PIPER_EXTRA_VOICES == {"amy": "/voices/amy.onnx"}


def test_piper_tts_synthesizes_valid_22050hz_wav_via_stub_binary(
    tmp_path: Path, test_settings: Settings
) -> None:
    shim, model, _ = _make_stub_piper_binary(tmp_path, mode="ok")
    cfg_settings = test_settings.model_copy(
        update={
            "PIPER_BIN_PATH": str(shim),
            "PIPER_VOICE_MODEL_PATH": str(model),
        }
    )
    assert is_piper_available(cfg_settings) is True

    out_wav = tmp_path / "media" / "sample.wav"
    res = PiperTtsService(cfg_settings).synthesize_wav(
        "Congestion control limits packet loss [1].", out_wav
    )
    assert res.wav_path == out_wav
    assert res.sample_rate_hz == 22050
    assert res.duration_seconds == pytest.approx(0.5, abs=0.05)
    assert "[1]" not in res.cleaned_text
    with wave.open(str(out_wav), "rb") as wf:
        assert wf.getframerate() == 22050


def test_piper_tts_raises_media_generation_failed_on_timeout_exit_or_missing(
    tmp_path: Path, test_settings: Settings
) -> None:
    # 1. Missing paths
    with pytest.raises(Exception) as missing_exc:
        PiperTtsService(test_settings).synthesize_wav("Hello world", tmp_path / "missing.wav")
    assert getattr(missing_exc.value, "code", None) == "MEDIA_GENERATION_FAILED"

    # 2. Subprocess non-zero exit
    shim_fail, model_fail, _ = _make_stub_piper_binary(tmp_path / "f", mode="fail")
    fail_settings = test_settings.model_copy(
        update={"PIPER_BIN_PATH": str(shim_fail), "PIPER_VOICE_MODEL_PATH": str(model_fail)}
    )
    with pytest.raises(Exception) as exit_exc:
        PiperTtsService(fail_settings).synthesize_wav("Hello world", tmp_path / "out_fail.wav")
    assert getattr(exit_exc.value, "code", None) == "MEDIA_GENERATION_FAILED"
    assert not (tmp_path / "out_fail.wav").exists()

    # 3. Hard timeout via stub runner
    def _timeout_runner(*args, **kwargs):
        raise subprocess.TimeoutExpired(cmd=args[0], timeout=kwargs.get("timeout", 1))

    shim_ok, model_ok, _ = _make_stub_piper_binary(tmp_path / "t", mode="ok")
    to_settings = test_settings.model_copy(
        update={
            "PIPER_BIN_PATH": str(shim_ok),
            "PIPER_VOICE_MODEL_PATH": str(model_ok),
            "PIPER_TIMEOUT_SECONDS": 2,
        }
    )
    with pytest.raises(Exception) as to_exc:
        PiperTtsService(to_settings, runner=_timeout_runner).synthesize_wav(
            "Timeout check", tmp_path / "out_timeout.wav"
        )
    assert getattr(to_exc.value, "code", None) == "MEDIA_GENERATION_FAILED"


def test_health_endpoint_reports_piper_availability(
    tmp_path: Path, test_settings: Settings, db_session: Session
) -> None:
    app_unavail = create_app(settings_override=test_settings)
    app_unavail.dependency_overrides[get_db] = lambda: db_session
    app_unavail.dependency_overrides[get_settings] = lambda: test_settings
    with TestClient(app_unavail) as tc:
        r0 = tc.get("/api/v1/health")
    assert r0.status_code == 200
    assert r0.json()["piper"] == "unavailable"

    shim, model, _ = _make_stub_piper_binary(tmp_path, mode="ok")
    avail_settings = test_settings.model_copy(
        update={"PIPER_BIN_PATH": str(shim), "PIPER_VOICE_MODEL_PATH": str(model)}
    )
    app_avail = create_app(settings_override=avail_settings)
    app_avail.dependency_overrides[get_db] = lambda: db_session
    app_avail.dependency_overrides[get_settings] = lambda: avail_settings
    with TestClient(app_avail) as tc:
        r1 = tc.get("/api/v1/health")
    assert r1.status_code == 200
    assert r1.json()["piper"] == "available"
