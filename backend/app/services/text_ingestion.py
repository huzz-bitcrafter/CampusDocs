"""Validate UTF-8 study sources and assign stable, one-based logical pages."""

from __future__ import annotations

import re

from app.core.errors import AppError
from app.services.pdf_service import ExtractedPageData, ExtractionOutput

TEXT_SOURCE_TYPES = {".txt": "text", ".md": "markdown"}
PAGE_CHARS = 4_000
# Tabs, CR/LF and explicit form-feed page breaks are valid plain text.
_BINARY_CONTROLS = re.compile(r"[\x00-\x08\x0b\x0e-\x1f\x7f-\x9f]")


def decode_text(payload: bytes) -> str:
    if payload.lstrip().startswith(b"%PDF-"):
        raise AppError("UNSUPPORTED_FILE_TYPE", "Upload PDF documents with a .pdf extension.", 400)
    try:
        text = payload.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise AppError("INVALID_TEXT", "Save the text or Markdown file as UTF-8 and try again.", 422) from exc
    if _BINARY_CONTROLS.search(text):
        raise AppError("INVALID_TEXT", "The uploaded file contains binary data.", 422)
    if not text.strip():
        raise AppError("TEXT_EMPTY", "The uploaded file contains no readable text.", 422)
    return text.replace("\r\n", "\n").replace("\r", "\n")


def extract_text_pages(payload: bytes) -> ExtractionOutput:
    """Preserve Markdown as source text, preferring natural breaks near a page boundary."""
    pages = []
    for section in decode_text(payload).split("\f"):
        start = 0
        while start < len(section):
            stop = min(len(section), start + PAGE_CHARS)
            if stop < len(section):
                for separator in ("\n\n", "\n", " "):
                    last = section.rfind(separator, start + PAGE_CHARS // 2, stop)
                    if last != -1:
                        stop = last + len(separator)
                        break
            body = section[start:stop].strip()
            if body:
                pages.append(ExtractedPageData(
                    page_number=len(pages) + 1,
                    raw_char_count=stop - start,
                    cleaned_text=body,
                    quality_flag="ok",
                ))
            start = stop
    return ExtractionOutput(page_count=len(pages), status="ready", pages=pages)
