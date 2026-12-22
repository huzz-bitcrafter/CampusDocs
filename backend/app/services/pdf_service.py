"""Page-preserving PyMuPDF extraction and cleaning service (POC-1 / Guide §5)."""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from pathlib import Path

import pymupdf

from app.core.errors import AppError


@dataclass
class ExtractedPageData:
    page_number: int
    raw_char_count: int
    cleaned_text: str
    quality_flag: str  # "ok" | "sparse"


@dataclass
class ExtractionOutput:
    page_count: int
    status: str  # "ready" | "low_quality_warning"
    pages: list[ExtractedPageData]


# Public name retained for callers of PdfService.extract_pages.
PdfExtractionOutput = ExtractionOutput


def _strip_control_chars(text: str) -> str:
    return "".join(
        ch for ch in text if ch != "\x00" and (ord(ch) >= 32 or ch in ("\n", "\r", "\t"))
    )


def _detect_repeated_edges(raw_pages: list[str]) -> set[str]:
    if len(raw_pages) < 3:
        return set()
    counts: dict[str, int] = {}
    for raw in raw_pages:
        lines = [ln.strip() for ln in _strip_control_chars(raw).splitlines() if ln.strip()]
        if not lines:
            continue
        for edge in {lines[0], lines[-1]}:
            if len(edge) <= 120:
                counts[edge] = counts.get(edge, 0) + 1
    threshold = max(2, math.ceil(len(raw_pages) * 0.5))
    return {line for line, cnt in counts.items() if cnt >= threshold}


def _clean_page_text(raw: str, repeated_edges: set[str]) -> str:
    text = _strip_control_chars(raw).replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"([A-Za-z])-\n([A-Za-z])", r"\1\2", text)
    lines = [ln.strip() for ln in text.split("\n")]
    if repeated_edges:
        while lines and lines[0] in repeated_edges:
            lines.pop(0)
        while lines and lines[-1] in repeated_edges:
            lines.pop()
    normalized = [re.sub(r"[ \t]{2,}", " ", ln) for ln in lines]
    joined = re.sub(r"\n{3,}", "\n\n", "\n".join(normalized))
    return joined.strip()


class PdfService:
    """Extracts and cleans PDF pages via PyMuPDF while preserving 1-based page numbers."""

    def extract_pages(self, pdf_path: Path, filename: str) -> ExtractionOutput:
        try:
            doc = pymupdf.open(str(pdf_path))
        except Exception as exc:
            raise AppError(
                code="UNSUPPORTED_FILE_TYPE",
                message="Could not parse uploaded file as a valid PDF.",
                status_code=400,
                details={"filename": filename, "reason": str(exc)},
            ) from exc

        try:
            if doc.is_encrypted:
                raise AppError(
                    code="PDF_ENCRYPTED",
                    message="This PDF is password-protected. Please upload an unlocked copy.",
                    status_code=422,
                    details={"filename": filename},
                )
            if doc.page_count == 0:
                raise AppError(
                    code="PDF_EMPTY",
                    message="The uploaded PDF contains 0 pages.",
                    status_code=422,
                    details={"filename": filename},
                )

            raw_pages: list[str] = []
            image_count = 0
            for idx in range(doc.page_count):
                page = doc[idx]
                raw_pages.append(page.get_text("text") or "")
                image_count += len(page.get_images(full=False))

            repeated_edges = _detect_repeated_edges(raw_pages)
            pages_out: list[ExtractedPageData] = []
            total_chars = 0
            sparse_pages = 0

            for idx, raw in enumerate(raw_pages):
                cleaned = _clean_page_text(raw, repeated_edges)
                char_len = len(cleaned)
                total_chars += char_len
                q_flag = "sparse" if char_len < 50 else "ok"
                if q_flag == "sparse":
                    sparse_pages += 1
                pages_out.append(
                    ExtractedPageData(
                        page_number=idx + 1,
                        raw_char_count=len(raw),
                        cleaned_text=cleaned,
                        quality_flag=q_flag,
                    )
                )

            avg_chars = total_chars / doc.page_count
            if total_chars == 0 and image_count == 0:
                raise AppError(
                    code="PDF_EMPTY",
                    message="The uploaded PDF contains no extractable text or page content.",
                    status_code=422,
                    details={"filename": filename},
                )
            if avg_chars < 30 and (image_count > 0 or total_chars == 0):
                raise AppError(
                    code="PDF_SCANNED_NO_TEXT",
                    message=(
                        "Image-only scanned PDF detected (insufficient selectable text). "
                        "OCR is deferred to v2."
                    ),
                    status_code=422,
                    details={"filename": filename},
                )

            status = "low_quality_warning" if (sparse_pages / doc.page_count) > 0.30 else "ready"
            return ExtractionOutput(page_count=doc.page_count, status=status, pages=pages_out)
        finally:
            doc.close()
