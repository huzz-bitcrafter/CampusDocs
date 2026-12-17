"""Piper TTS subprocess narration service and health availability checks (PRD OQ #3)."""

from __future__ import annotations

import logging
import re
import shutil
import subprocess
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

from app.core.config import Settings
from app.core.errors import AppError

logger = logging.getLogger("campusdocs.audio")

MAX_PIPER_TIMEOUT_SECONDS = 120


@dataclass(frozen=True)
class AudioSynthesisResult:
    wav_path: Path
    duration_seconds: float
    sample_rate_hz: int
    cleaned_text: str


def clean_narration_text(text: str) -> str:
    """Strip inline [n] citation markers and Markdown syntax before TTS synthesis."""
    cleaned = re.sub(r"\[(?:\d+(?:\s*,\s*\d+)*)\]", "", text or "")
    cleaned = re.sub(r"```[\s\S]*?```", " ", cleaned)
    cleaned = re.sub(r"`([^`]+)`", r"\1", cleaned)
    cleaned = re.sub(r"\*\*([^*]+)\*\*", r"\1", cleaned)
    cleaned = re.sub(r"\*([^*]+)\*", r"\1", cleaned)
    cleaned = re.sub(r"^#{1,6}\s+", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def resolve_piper_paths(settings: Settings) -> tuple[str | None, Path | None, Path | None]:
    """Resolve Piper binary, voice .onnx model, and optional .onnx.json config paths."""
    raw_bin = (settings.PIPER_BIN_PATH or "").strip()
    resolved_bin: str | None = None
    if raw_bin:
        candidate = Path(raw_bin)
        if candidate.is_file():
            resolved_bin = str(candidate)
        elif "/" not in raw_bin and "\\" not in raw_bin:
            resolved_bin = shutil.which(raw_bin)
    else:
        resolved_bin = shutil.which("piper")

    raw_model = (settings.PIPER_VOICE_MODEL_PATH or "").strip()
    resolved_model: Path | None = None
    if raw_model:
        model_candidate = Path(raw_model)
        if model_candidate.is_file():
            resolved_model = model_candidate

    raw_cfg = (settings.PIPER_VOICE_CONFIG_PATH or "").strip()
    resolved_cfg: Path | None = None
    if raw_cfg:
        cfg_candidate = Path(raw_cfg)
        if cfg_candidate.is_file():
            resolved_cfg = cfg_candidate
    elif resolved_model is not None:
        inferred = Path(f"{resolved_model}.json")
        if inferred.is_file():
            resolved_cfg = inferred

    return resolved_bin, resolved_model, resolved_cfg


def is_piper_available(settings: Settings) -> bool:
    """Return True only when both the Piper executable and .onnx voice model exist."""
    bin_path, model_path, _ = resolve_piper_paths(settings)
    return bool(bin_path and model_path is not None)


def _inspect_wav(wav_path: Path) -> tuple[float, int]:
    """Validate WAV container and return (duration_seconds, sample_rate_hz)."""
    if not wav_path.is_file() or wav_path.stat().st_size <= 44:
        raise AppError(
            code="MEDIA_GENERATION_FAILED",
            message="Piper TTS produced an empty or missing WAV audio output.",
            status_code=500,
        )
    try:
        with wave.open(str(wav_path), "rb") as wf:
            frames = wf.getnframes()
            rate = wf.getframerate()
            if frames <= 0 or rate <= 0:
                raise ValueError("Zero-frame WAV")
            return round(frames / float(rate), 3), int(rate)
    except Exception as exc:
        raise AppError(
            code="MEDIA_GENERATION_FAILED",
            message="Piper TTS produced an invalid WAV container.",
            status_code=500,
        ) from exc


class PiperTtsService:
    """Subprocess wrapper invoking local Piper CLI cleanly (shell=False, bounded timeout)."""

    def __init__(
        self,
        settings: Settings,
        runner: Callable[..., subprocess.CompletedProcess[bytes]] | None = None,
    ) -> None:
        self.settings = settings
        self._runner = runner or subprocess.run

    def synthesize_wav(self, text: str, output_wav_path: Path) -> AudioSynthesisResult:
        cleaned = clean_narration_text(text)
        if not cleaned:
            raise AppError(
                code="MEDIA_GENERATION_FAILED",
                message="Cannot synthesize narration from empty text.",
                status_code=500,
            )

        bin_path, model_path, cfg_path = resolve_piper_paths(self.settings)
        if not bin_path or model_path is None:
            raise AppError(
                code="MEDIA_GENERATION_FAILED",
                message=(
                    "Piper TTS binary or voice model (.onnx) is not configured or missing on disk."
                ),
                status_code=500,
            )

        target = Path(output_wav_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists():
            target.unlink(missing_ok=True)

        cmd = [
            bin_path,
            "--model",
            str(model_path),
            "--output_file",
            str(target),
        ]
        if cfg_path is not None:
            cmd.extend(["--config", str(cfg_path)])

        timeout_sec = max(1, min(int(self.settings.PIPER_TIMEOUT_SECONDS), MAX_PIPER_TIMEOUT_SECONDS))

        try:
            self._runner(
                cmd,
                input=cleaned.encode("utf-8"),
                capture_output=True,
                shell=False,
                check=True,
                timeout=timeout_sec,
            )
            duration_sec, sample_rate_hz = _inspect_wav(target)
        except AppError:
            target.unlink(missing_ok=True)
            raise
        except subprocess.TimeoutExpired as exc:
            target.unlink(missing_ok=True)
            logger.warning("Piper TTS timed out after %ss", timeout_sec)
            raise AppError(
                code="MEDIA_GENERATION_FAILED",
                message=f"Piper TTS synthesis timed out after {timeout_sec}s.",
                status_code=500,
            ) from exc
        except subprocess.CalledProcessError as exc:
            target.unlink(missing_ok=True)
            logger.warning("Piper TTS exited non-zero (%s)", exc.returncode)
            raise AppError(
                code="MEDIA_GENERATION_FAILED",
                message="Piper TTS narration process failed.",
                status_code=500,
                details={"returncode": exc.returncode},
            ) from exc
        except Exception as exc:
            target.unlink(missing_ok=True)
            logger.exception("Unexpected failure invoking Piper TTS")
            raise AppError(
                code="MEDIA_GENERATION_FAILED",
                message="Piper TTS synthesis encountered an unexpected error.",
                status_code=500,
            ) from exc

        return AudioSynthesisResult(
            wav_path=target,
            duration_seconds=duration_sec,
            sample_rate_hz=sample_rate_hz,
            cleaned_text=cleaned,
        )
