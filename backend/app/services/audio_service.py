"""Piper TTS subprocess narration service and health availability checks (PRD OQ #3)."""

from __future__ import annotations

import hashlib
import json
import logging
import re
import shutil
import subprocess
import threading
import uuid
import wave
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from typing import Any, Callable

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings
from app.core.errors import AppError
from app.db.models import Conversation, MediaArtifact, Message, Workspace
from app.db.session import create_db_engine
from app.schemas.chat import AudioOverviewPayloadOut
from app.services.llm_service import GeminiClient
from app.services.workspace_tree import require_ai_enabled, require_unlocked

logger = logging.getLogger("campusdocs.audio")

MAX_PIPER_TIMEOUT_SECONDS = 120
# Allow headroom beyond the worker's hard timeout before a retry may supersede it.
JOB_EXPIRY = timedelta(seconds=MAX_PIPER_TIMEOUT_SECONDS + 60)
# Bound memory even for many distinct requests. The DB also enforces one active
# job per recording across processes.
_source_locks = tuple(threading.Lock() for _ in range(64))

AUDIO_SCRIPT_SYSTEM_INSTRUCTION = (
    "You are CampusDocs, an academic audio narrator. "
    "Rewrite the provided cited study answer into a concise, natural-sounding spoken overview "
    "(about 60 to 120 words, 3 to 5 clear sentences). "
    "Use ONLY facts present in the provided answer and source excerpts. "
    "Do NOT output bracketed citations like [1], markdown formatting, bullet points, or emojis."
)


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


@lru_cache(maxsize=64)
def _file_hash(path: Path, mtime_ns: int, size: int) -> str:
    # The stat fields invalidate this process-local cache when a model is replaced.
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


@dataclass(frozen=True)
class PiperVoice:
    id: str
    model: Path
    config: Path

    @property
    def version(self) -> str:
        hashes = []
        for path in (self.model, self.config):
            stat = path.stat()
            hashes.append(_file_hash(path, stat.st_mtime_ns, stat.st_size))
        return hashlib.sha256("".join(hashes).encode()).hexdigest()

    @property
    def label(self) -> str:
        # Piper filenames use locale-speaker-quality, e.g. en_US-amy-medium.
        locale, _, name = self.id.partition("-")
        if not name:
            return self.id
        speaker = name.rsplit("-", 1)[0].replace("_", " ").title()
        return f"{speaker} ({locale.replace('_', '-')})"


def piper_voices(settings: Settings) -> dict[str, PiperVoice]:
    """Installed server-approved models only. A client ID never becomes a path."""
    binary, model, config = resolve_piper_paths(settings)
    if not binary:
        return {}
    voices = {}
    if model and config:
        voices[model.stem] = PiperVoice(model.stem, model, config)
    for voice_id, raw in settings.PIPER_EXTRA_VOICES.items():
        model = Path(raw)
        config = Path(f"{model}.json")
        if (
            voice_id not in voices
            and re.fullmatch(r"[A-Za-z0-9_-]{1,128}", voice_id)
            and model.is_absolute()
            and model.suffix == ".onnx"
            and model.stem == voice_id
            and model.is_file()
            and config.is_file()
        ):
            voices[voice_id] = PiperVoice(voice_id, model, config)
    return voices


def select_voice(settings: Settings, voice_id: str | None) -> PiperVoice:
    voices = piper_voices(settings)
    if voice_id is None and voices:
        return next(iter(voices.values()))
    if voice_id in voices:
        return voices[voice_id]
    if not voices:
        raise AppError("MEDIA_GENERATION_FAILED", "No Piper voices are installed.", 503)
    raise AppError("VALIDATION_ERROR", "The selected Piper voice is unavailable.", 422)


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

    def with_voice(self, voice: PiperVoice) -> PiperTtsService:
        # Requests must not mutate process-wide Settings or affect concurrent video jobs.
        return PiperTtsService(
            self.settings.model_copy(update={
                "PIPER_VOICE_MODEL_PATH": str(voice.model),
                "PIPER_VOICE_CONFIG_PATH": str(voice.config),
            }),
            runner=self._runner,
        )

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


def _estimate_spoken_seconds(script_text: str) -> int:
    words = len([w for w in script_text.split() if w.strip()])
    return max(5, min(180, round(words / 2.4)))


def build_audio_overview_payload(
    artifact: MediaArtifact,
    *,
    cached: bool,
) -> AudioOverviewPayloadOut:
    """The script can be available before the audio file exists."""
    citations = artifact.citations_json or []
    unique_files = {
        str(c.get("file_name"))
        for c in citations
        if isinstance(c, dict) and c.get("file_name")
    }
    return AudioOverviewPayloadOut(
        artifact_id=str(artifact.id),
        message_id=str(artifact.message_id) if artifact.message_id else None,
        voice_id=artifact.voice_id,
        voice_version=artifact.voice_version,
        status=artifact.status,
        script_text=artifact.script_text or "",
        duration_estimate_sec=int(artifact.duration_seconds or 0),
        source_count=len(unique_files) or 1,
        cached=cached,
        created_at=artifact.created_at,
    )


def generate_audio_overview_script(
    db: Session,
    *,
    user_id: uuid.UUID,
    workspace_id: uuid.UUID,
    message: Message,
    llm_client: GeminiClient,
) -> str:
    """Use Gemini free-tier client to write a grounded, [n]-free spoken audio overview script."""
    citations = message.citations_json or []
    source_lines: list[str] = []
    for idx, cite in enumerate(citations[:5], start=1):
        if not isinstance(cite, dict):
            continue
        fname = str(cite.get("file_name") or "source.pdf")
        page = cite.get("page_number", "?")
        excerpt = str(cite.get("excerpt") or "").strip()[:500]
        if excerpt:
            source_lines.append(f"Source {idx} ({fname}, page {page}): {excerpt}")

    sources_section = "\n".join(source_lines) if source_lines else "No external excerpt snippets."
    prompt = (
        f"Cited answer:\n{message.content[:2500]}\n\n"
        f"Supporting excerpts:\n{sources_section}\n\n"
        "Write the concise spoken Audio Overview script now (plain prose, no [n] markers)."
    )
    llm_res = llm_client.generate_grounded_answer(
        prompt,
        system_instruction=AUDIO_SCRIPT_SYSTEM_INSTRUCTION,
        db=db,
        user_id=user_id,
        workspace_id=workspace_id,
        endpoint=f"/workspaces/{workspace_id}/messages/{message.id}/audio-overview",
        cache_key=None,
        max_output_tokens=320,
        temperature=0.2,
    )
    cleaned = clean_narration_text(llm_res.text)
    if not cleaned:
        raise AppError(
            code="MEDIA_GENERATION_FAILED",
            message="Gemini returned an empty Audio Overview script.",
            status_code=500,
        )
    return cleaned


def audio_unavailable_reason(artifact: MediaArtifact) -> str | None:
    """One definition for cache lookups, history restoration and status polling."""
    if artifact.artifact_type != "audio_overview":
        return None
    if artifact.status == "ready":
        if not artifact.file_path or not Path(artifact.file_path).is_file():
            return "Recording missing. Generate the overview again."
    elif artifact.status in ("pending", "generating"):
        # SQLite returns naive UTC timestamps even for timezone-aware columns.
        created = artifact.created_at
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) - created > JOB_EXPIRY:
            return "Recording timed out. Generate the overview again."
    else:
        return artifact.error_message or "Recording failed."
    return None


def _digest(*parts: Any) -> str:
    return hashlib.sha256(json.dumps(parts, sort_keys=True).encode()).hexdigest()


def prepare_recording(
    db: Session,
    *,
    workspace_id: uuid.UUID,
    message_id: uuid.UUID | None,
    topic: str,
    voice: PiperVoice,
    source_key: str,
    generate: Callable[[], tuple[str, list[dict[str, Any]]]],
    check_selection: Callable[[], str] | None = None,
) -> tuple[MediaArtifact, bool]:
    """Share one grounded script across voices, but never share recordings across models."""
    version = voice.version
    cache_key = _digest(str(workspace_id), source_key, voice.id, version)
    cache_query = select(MediaArtifact).where(
        MediaArtifact.workspace_id == workspace_id,
        MediaArtifact.message_id == message_id,
        MediaArtifact.artifact_type == "audio_overview",
        MediaArtifact.audio_cache_key == cache_key,
    )
    with _source_locks[hash(source_key) % len(_source_locks)]:
        existing = db.scalar(cache_query.execution_options(populate_existing=True))
        if existing:
            reason = audio_unavailable_reason(existing)
            if reason is None:
                return existing, True
            existing.status = "failed"
            existing.error_message = reason
            existing.audio_cache_key = None
            db.flush()

        prior = db.scalar(
            select(MediaArtifact)
            .where(
                MediaArtifact.workspace_id == workspace_id,
                MediaArtifact.message_id == message_id,
                MediaArtifact.artifact_type == "audio_overview",
                MediaArtifact.audio_source_key == source_key,
                MediaArtifact.script_text.is_not(None),
            )
            .order_by(MediaArtifact.created_at.desc(), MediaArtifact.id.desc())
            .limit(1)
        )
        if prior and prior.script_text:
            script, citations = prior.script_text, prior.citations_json
        else:
            script, citations = generate()
        if check_selection and check_selection() != source_key:
            raise AppError("VALIDATION_ERROR", "Selected sources changed. Request a new overview.", 409)
        artifact = MediaArtifact(
            id=uuid.uuid4(),
            workspace_id=workspace_id,
            message_id=message_id,
            artifact_type="audio_overview",
            topic=topic[:255],
            script_text=script,
            citations_json=citations,
            voice_id=voice.id,
            voice_version=version,
            audio_source_key=source_key,
            audio_cache_key=cache_key,
            duration_seconds=_estimate_spoken_seconds(script),
            status="pending",
            pipeline_step="narration",
        )
        db.add(artifact)
        try:
            db.commit()
        except IntegrityError:
            # A second API worker may have inserted this key while we generated prose.
            db.rollback()
            winner = db.scalar(cache_query)
            if winner and not audio_unavailable_reason(winner):
                return winner, True
            raise
        return artifact, False


def prepare_audio_overview_artifact(
    db: Session,
    *,
    user_id: uuid.UUID,
    workspace_id: uuid.UUID,
    message_id: uuid.UUID,
    llm_client: GeminiClient,
    voice: PiperVoice,
) -> tuple[MediaArtifact, bool]:
    """Verify isolation (404 otherwise), return cached artifact if present, or queue new pending row."""
    row = db.execute(
        select(Message, Conversation, Workspace)
        .join(Conversation, Message.conversation_id == Conversation.id)
        .join(Workspace, Conversation.workspace_id == Workspace.id)
        .where(
            Message.id == message_id,
            Workspace.id == workspace_id,
            Workspace.user_id == user_id,
        )
    ).first()
    if row is None:
        raise AppError(
            code="MESSAGE_NOT_FOUND",
            message="Message not found in this workspace.",
            status_code=404,
        )

    msg, conv, workspace = row
    require_unlocked(workspace)
    require_ai_enabled(workspace)
    if msg.role != "assistant" or msg.insufficient_evidence:
        raise AppError(
            code="MEDIA_GENERATION_FAILED",
            message="Audio Overview is available only for grounded assistant answers.",
            status_code=400,
        )

    return prepare_recording(
        db,
        workspace_id=workspace_id,
        message_id=msg.id,
        topic=conv.title or "Audio Overview",
        voice=voice,
        source_key=_digest("answer-v1", str(msg.id), msg.content, msg.citations_json),
        generate=lambda: (
            generate_audio_overview_script(
                db, user_id=user_id, workspace_id=workspace_id, message=msg, llm_client=llm_client
            ),
            list(msg.citations_json or []),
        ),
    )


def process_audio_overview_synthesis(
    artifact_id: uuid.UUID,
    settings: Settings,
    *,
    tts_service: PiperTtsService | None = None,
) -> None:
    """Background worker transitioning audio_overview artifact pending -> generating -> ready|failed."""
    engine = create_db_engine(settings.DATABASE_URL)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, expire_on_commit=False, bind=engine)
    db = SessionLocal()
    try:
        art = db.get(MediaArtifact, artifact_id)
        if art is None or art.status != "pending":
            return
        art.status = "generating"
        art.pipeline_step = "narration"
        art.error_message = None
        db.add(art)
        db.commit()

        target_wav = (
            settings.storage_root
            / "media"
            / str(art.workspace_id)
            / f"audio_{art.id}.wav"
        )
        piper = tts_service or PiperTtsService(settings)
        try:
            synth = piper.synthesize_wav(art.script_text or "", target_wav)
        except AppError as exc:
            art.status = "failed"
            art.audio_cache_key = None
            art.error_message = exc.message
            db.add(art)
            db.commit()
            return
        except Exception:
            logger.exception("Unexpected audio synthesis failure artifact_id=%s", artifact_id)
            art.status = "failed"
            art.audio_cache_key = None
            art.error_message = "Audio synthesis failed."
            db.add(art)
            db.commit()
            return

        art.file_path = str(synth.wav_path)
        art.duration_seconds = max(1, round(synth.duration_seconds))
        art.status = "ready"
        art.pipeline_step = "done"
        art.error_message = None
        db.add(art)
        db.commit()
    finally:
        db.close()
        engine.dispose()
