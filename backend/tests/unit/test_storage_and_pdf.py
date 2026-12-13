"""Unit tests for StorageService validation and PdfService PyMuPDF extraction."""

from __future__ import annotations

import uuid
from pathlib import Path

import pymupdf
import pytest

from app.core.config import Settings
from app.core.errors import AppError
from app.services.pdf_service import PdfService
from app.services.storage_service import StorageService

TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00"
    b"\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _make_text_pdf_bytes(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    data = doc.tobytes()
    doc.close()
    return data


def test_storage_rejects_non_pdf_and_bad_magic_bytes(test_settings: Settings) -> None:
    svc = StorageService(test_settings)
    wid = uuid.uuid4()
    did = uuid.uuid4()

    with pytest.raises(AppError) as ext_err:
        svc.validate_and_store_pdf(wid, did, "notes.docx", "application/msword", b"PK\x03\x04")
    assert ext_err.value.code == "UNSUPPORTED_FILE_TYPE"

    with pytest.raises(AppError) as mime_err:
        svc.validate_and_store_pdf(wid, did, "notes.pdf", "text/plain", b"%PDF-1.7\n")
    assert mime_err.value.code == "UNSUPPORTED_FILE_TYPE"

    with pytest.raises(AppError) as octet_err:
        svc.validate_and_store_pdf(wid, did, "notes.pdf", "application/octet-stream", b"%PDF-1.7\n")
    assert octet_err.value.code == "UNSUPPORTED_FILE_TYPE"

    with pytest.raises(AppError) as magic_err:
        svc.validate_and_store_pdf(wid, did, "fake.pdf", "application/pdf", b"NOT_A_PDF")
    assert magic_err.value.code == "UNSUPPORTED_FILE_TYPE"

    with pytest.raises(AppError) as empty_err:
        svc.validate_and_store_pdf(wid, did, "empty.pdf", "application/pdf", b"")
    assert empty_err.value.code == "PDF_EMPTY"

    oversized_pdf = b"%PDF-1.4\n" + (b"0" * test_settings.MAX_PDF_BYTES)
    with pytest.raises(AppError) as size_err:
        svc.validate_and_store_pdf(wid, did, "huge.pdf", "application/pdf", oversized_pdf)
    assert size_err.value.code == "FILE_TOO_LARGE"
    assert size_err.value.status_code == 413

    valid_bytes = _make_text_pdf_bytes("Valid PDF stored via UUID path.")
    stored_path, sha256 = svc.validate_and_store_pdf(
        wid, did, "../../evil_name.pdf", "application/pdf", valid_bytes
    )
    assert stored_path.exists()
    assert stored_path.name == f"{did}.pdf"
    assert stored_path.parent.name == str(wid)
    assert len(sha256) == 64


def test_storage_validates_cover_image_magic_bytes_and_size(test_settings: Settings) -> None:
    svc = StorageService(test_settings)
    wid = uuid.uuid4()

    path, mime = svc.validate_and_store_cover(wid, TINY_PNG)
    assert path.exists()
    assert mime == "image/png"

    with pytest.raises(AppError) as bad_type:
        svc.validate_and_store_cover(wid, b"GIF89a\x01\x00\x01\x00")
    assert bad_type.value.code == "UNSUPPORTED_FILE_TYPE"

    oversized = TINY_PNG + (b"\x00" * (test_settings.MAX_COVER_IMAGE_BYTES + 1))
    with pytest.raises(AppError) as too_big:
        svc.validate_and_store_cover(wid, oversized)
    assert too_big.value.code == "FILE_TOO_LARGE"


def test_pdf_service_handles_valid_encrypted_blank_and_scanned(tmp_path: Path) -> None:
    pdf_svc = PdfService()

    # Valid text PDF
    valid_path = tmp_path / "valid.pdf"
    valid_path.write_bytes(
        _make_text_pdf_bytes(
            "TCP Congestion Control uses slow start and congestion avoidance to prevent collapse."
        )
    )
    out = pdf_svc.extract_pages(valid_path, "valid.pdf")
    assert out.page_count == 1
    assert out.status == "ready"
    assert "TCP Congestion Control" in out.pages[0].cleaned_text

    # Blank PDF
    blank_path = tmp_path / "blank.pdf"
    blank_doc = pymupdf.open()
    blank_doc.new_page()
    blank_doc.save(str(blank_path))
    blank_doc.close()
    with pytest.raises(AppError) as blank_err:
        pdf_svc.extract_pages(blank_path, "blank.pdf")
    assert blank_err.value.code == "PDF_EMPTY"

    # Encrypted PDF
    enc_path = tmp_path / "enc.pdf"
    src = pymupdf.open(str(valid_path))
    src.save(
        str(enc_path),
        encryption=pymupdf.PDF_ENCRYPT_AES_256,
        user_pw="user",
        owner_pw="owner",
    )
    src.close()
    with pytest.raises(AppError) as enc_err:
        pdf_svc.extract_pages(enc_path, "enc.pdf")
    assert enc_err.value.code == "PDF_ENCRYPTED"

    # Scanned image-only PDF
    scan_path = tmp_path / "scan.pdf"
    src2 = pymupdf.open(str(valid_path))
    pix = src2[0].get_pixmap(dpi=100)
    src2.close()
    scan_doc = pymupdf.open()
    p = scan_doc.new_page(width=pix.width, height=pix.height)
    p.insert_image(p.rect, stream=pix.tobytes("png"))
    scan_doc.save(str(scan_path))
    scan_doc.close()
    with pytest.raises(AppError) as scan_err:
        pdf_svc.extract_pages(scan_path, "scan.pdf")
    assert scan_err.value.code == "PDF_SCANNED_NO_TEXT"
