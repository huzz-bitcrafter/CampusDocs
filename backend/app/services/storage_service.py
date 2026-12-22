"""Private local file storage and magic-byte validation (Rules.md §3.3-3.4)."""

from __future__ import annotations

import hashlib
import uuid
from pathlib import Path

from app.core.config import Settings
from app.core.errors import AppError
from app.services.text_ingestion import TEXT_SOURCE_TYPES, decode_text

ALLOWED_COVER_MAGIC: dict[str, tuple[str, ...]] = {
    "image/png": (".png",),
    "image/jpeg": (".jpg", ".jpeg"),
    "image/webp": (".webp",),
}


def detect_image_mime_from_magic(payload: bytes) -> str | None:
    if payload.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if payload.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(payload) >= 12 and payload[:4] == b"RIFF" and payload[8:12] == b"WEBP":
        return "image/webp"
    return None


class StorageService:
    """Manages private uploads and workspace media files outside public static roots."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.uploads_dir = settings.storage_root / "uploads"
        self.media_dir = settings.storage_root / "media"

    def _safe_resolve(self, root: Path, relative_target: Path) -> Path:
        root_resolved = root.resolve()
        candidate = (root_resolved / relative_target).resolve()
        if root_resolved != candidate and root_resolved not in candidate.parents:
            raise AppError(
                code="WORKSPACE_FORBIDDEN",
                message="Invalid storage path requested.",
                status_code=403,
            )
        return candidate

    def validate_and_store_document(
        self,
        workspace_id: uuid.UUID,
        document_id: uuid.UUID,
        filename: str,
        content_type: str | None,
        payload: bytes,
    ) -> tuple[Path, str, str]:
        suffix = Path(filename).suffix.lower()
        if len(filename) > 255 or any(ord(ch) < 32 for ch in filename):
            raise AppError("UNSUPPORTED_FILE_TYPE", "Choose a file name of up to 255 printable characters.", 400)
        if suffix == ".pdf":
            path, digest = self.validate_and_store_pdf(workspace_id, document_id, filename, content_type, payload)
            return path, digest, "pdf"
        if suffix not in TEXT_SOURCE_TYPES:
            raise AppError("UNSUPPORTED_FILE_TYPE", "Upload a PDF, TXT or Markdown (.md) file.", 400)
        mime = (content_type or "").split(";")[0].strip().lower()
        allowed = {"", "application/octet-stream", "text/plain"}
        if suffix == ".md":
            allowed.update({"text/markdown", "text/x-markdown"})
        if mime not in allowed:
            raise AppError("UNSUPPORTED_FILE_TYPE", "File type does not match the text extension.", 400)
        if len(payload) > self.settings.MAX_PDF_BYTES:
            raise AppError("FILE_TOO_LARGE", "File exceeds the maximum upload size.", 413)
        decode_text(payload)
        path, digest = self._store_upload(workspace_id, document_id, suffix, payload)
        return path, digest, TEXT_SOURCE_TYPES[suffix]

    def validate_and_store_pdf(
        self,
        workspace_id: uuid.UUID,
        document_id: uuid.UUID,
        filename: str,
        content_type: str | None,
        payload: bytes,
    ) -> tuple[Path, str]:
        if not filename.lower().endswith(".pdf"):
            raise AppError(
                code="UNSUPPORTED_FILE_TYPE",
                message="A PDF document needs a .pdf extension.",
                status_code=400,
                details={"filename": filename},
            )
        normalized_mime = (content_type or "").split(";")[0].strip().lower()
        if normalized_mime not in ("application/pdf", "application/x-pdf"):
            raise AppError(
                code="UNSUPPORTED_FILE_TYPE",
                message="Uploaded file MIME type must be application/pdf.",
                status_code=400,
                details={"filename": filename, "content_type": content_type},
            )
        if len(payload) == 0:
            raise AppError(
                code="PDF_EMPTY",
                message="The uploaded PDF contains 0 bytes.",
                status_code=422,
                details={"filename": filename},
            )
        if len(payload) > self.settings.MAX_PDF_BYTES:
            raise AppError(
                code="FILE_TOO_LARGE",
                message="File exceeds the 25 MB maximum upload size per PDF.",
                status_code=413,
                details={"filename": filename, "size_bytes": len(payload)},
            )
        if not payload[:8].lstrip().startswith(b"%PDF-"):
            raise AppError(
                code="UNSUPPORTED_FILE_TYPE",
                message="File failed %PDF- magic header verification.",
                status_code=400,
                details={"filename": filename},
            )

        return self._store_upload(workspace_id, document_id, ".pdf", payload)

    def _store_upload(
        self, workspace_id: uuid.UUID, document_id: uuid.UUID, suffix: str, payload: bytes
    ) -> tuple[Path, str]:
        sha256_hash = hashlib.sha256(payload).hexdigest()
        dest = self._safe_resolve(
            self.uploads_dir, Path(str(workspace_id)) / f"{document_id}{suffix}"
        )
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(payload)
        return dest, sha256_hash

    def validate_and_store_cover(
        self,
        workspace_id: uuid.UUID,
        payload: bytes,
        content_type: str | None = None,
    ) -> tuple[Path, str]:
        if content_type is not None:
            normalized_mime = content_type.split(";")[0].strip().lower()
            if normalized_mime not in ("image/png", "image/jpeg", "image/jpg", "image/webp"):
                raise AppError(
                    code="UNSUPPORTED_FILE_TYPE",
                    message="Cover image MIME type must be PNG, JPEG, or WebP.",
                    status_code=400,
                )
        if len(payload) == 0 or len(payload) > self.settings.MAX_COVER_IMAGE_BYTES:
            raise AppError(
                code="FILE_TOO_LARGE",
                message="Cover image must be non-empty and under 5 MB.",
                status_code=413,
            )
        detected_mime = detect_image_mime_from_magic(payload)
        if detected_mime is None:
            raise AppError(
                code="UNSUPPORTED_FILE_TYPE",
                message="Cover image must be a valid PNG, JPEG, or WebP file.",
                status_code=400,
            )
        ext = ALLOWED_COVER_MAGIC[detected_mime][0]
        ws_media_dir = self._safe_resolve(self.media_dir, Path(str(workspace_id)))
        ws_media_dir.mkdir(parents=True, exist_ok=True)
        # Remove prior cover_* files for this workspace so storage stays clean
        for old in ws_media_dir.glob("cover_*"):
            if old.is_file():
                old.unlink(missing_ok=True)
        dest = ws_media_dir / f"cover_{uuid.uuid4().hex[:12]}{ext}"
        dest.write_bytes(payload)
        return dest, detected_mime

    def delete_workspace_cover(self, workspace_id: uuid.UUID) -> None:
        ws_media_dir = self._safe_resolve(self.media_dir, Path(str(workspace_id)))
        if not ws_media_dir.exists():
            return
        for old in ws_media_dir.glob("cover_*"):
            if old.is_file():
                old.unlink(missing_ok=True)

    def find_workspace_cover(self, workspace_id: uuid.UUID) -> tuple[Path, str] | None:
        ws_media_dir = self._safe_resolve(self.media_dir, Path(str(workspace_id)))
        if not ws_media_dir.exists():
            return None
        for candidate in sorted(ws_media_dir.glob("cover_*"), reverse=True):
            if candidate.is_file():
                mime = detect_image_mime_from_magic(candidate.read_bytes()[:16]) or "image/png"
                return candidate, mime
        return None

    def delete_file(self, stored_path: str | Path) -> None:
        path = Path(stored_path)
        if path.exists() and path.is_file():
            path.unlink(missing_ok=True)
