# CampusDocs — POC-1 → POC-4 Observations & Run Log (Phase 1 / W1)

> **Date:** 2026-12-12  
> **Script:** `scripts/extract_pdf.py`  
> **Raw outputs:** `docs/poc/poc1_extracted_sample.json`, `docs/poc/poc1_3_run_output.json`

---

## 1. Run Environment & Corpus Used

- **Python / Runtime:** Python `3.12.7` (`backend/.venv`) with PyMuPDF `2.2`, `sentence-transformers==6.3.0` (`all-MiniLM-L6-v2`), `chromadb==1.5.9`, `google-genai==3.9.0`.
- **Documents tested (workspace A `ws_campusdocs_a`):**
  1. `docs/source-reports/CampusDocs_Development_Roadmap_Guide.pdf` (`15` pages, `sha256: a06ccab87515917f...`)
  2. `docs/source-reports/CampusDocs_Project_Progress_Report.pdf` (`6` pages, `sha256: e2345f95f9716f6a...`)
- **Workspace B isolation probe (`ws_electronics_b`):** `data/poc_fixtures/digital_electronics_isol_probe.pdf` (`1` page, `sha256: 8ddcd817e3510e80...`).
- **Scripted negative PDF fixtures (`data/poc_fixtures/`, gitignored):** `encrypted_sample.pdf`, `scan_no_text.pdf`, `blank_1page.pdf`.

---

## 2. Measured Results (`scripts/extract_pdf.py --skip-llm`)

### POC-1 — Page-Preserving Extraction & Validation
| File | Pages | Non-Empty Pages | Status / Code | Pass? |
| :--- | :---: | :---: | :--- | :---: |
| `CampusDocs_Development_Roadmap_Guide.pdf` | 15 | 15 (`100.0%`) | `ready` | PASS |
| `CampusDocs_Project_Progress_Report.pdf` | 6 | 6 (`100.0%`) | `ready` | PASS |
| `digital_electronics_isol_probe.pdf` | 1 | 1 (`100.0%`) | `ready` | PASS |
| `encrypted_sample.pdf` | — | — | `PDF_ENCRYPTED` | PASS |
| `scan_no_text.pdf` | — | — | `PDF_SCANNED_NO_TEXT` | PASS |
| `blank_1page.pdf` | — | — | `PDF_EMPTY` | PASS |

### POC-2 — Chunking Variants & `all-MiniLM-L6-v2` Embeddings
| Variant | Total Chunks (`ws_a` + `ws_b`) | Vector Dim | Max L2 Norm Error | Total Embed Time (ms) | `ms / chunk` | Same-Topic Cosine | Cross-Topic Cosine |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`900 / 120`** *(Baseline)* | 59 (`58 + 1`) | 384 | `0.0` | `1417.0` | `24.02` | `0.1207` | `-0.0038` |
| **`600 / 100`** *(Tuned Alt)* | 88 (`87 + 1`) | 384 | `0.0` | `2132.7` | `24.24` | `0.1166` | `-0.0038` |

### POC-3 — Multi-Document Retrieval & Early Isolation / OOS Probes (`top_k = 5`)
- **Multi-document hit check (`900 / 120`):** `2/3` queries retrieved passages spanning both PDFs (`avg_query_ms = 17.43 ms`), top cosine similarities `0.5549`, `0.4562`, `0.6149`.
- **Multi-document hit check (`600 / 100`):** `2/3` queries retrieved passages spanning both PDFs (`avg_query_ms = 15.33 ms`), top cosine similarities `0.6443`, `0.6760`, `0.5547`.
- **Workspace isolation probe (early `POC-5`):**
  - Unfiltered query (`"How does a 4-variable Karnaugh Map order minterms?"`): `unfiltered_returned_ws_b = true` (confirmed cross-workspace contamination without backend filter).
  - Workspace-filtered query (`where={"$and": [{"workspace_id": "ws_campusdocs_a"}, ...]}`): `filtered_ws_a_leaks_from_b = 0`.
- **Out-of-scope pre-check (early `POC-6`):** `"Who won the ICC Cricket World Cup 2023?"` yielded `top_similarity = 0.1957` (cleanly below the initial `0.28` cutoff).

### POC-4 — Grounded Gemini Free-Tier Verification
- **Fail-loudly configuration check:** Running `python scripts\extract_pdf.py` without `GEMINI_API_KEY` in `.env` raises `MissingConfigurationError` cleanly and exits non-zero (`Rules.md §2.1`).
- **Live Gemini API execution status:** **PENDING `GEMINI_API_KEY` + full 7-fixture course corpus** (`tests/fixtures/pdf/` & `tests/fixtures/gold_queries.json` per `docs/specs/_sync/POC1-4_Test_Dataset_and_Verification_Checklist.md`).

---

## 3. Preliminary Chunking Decision & Engineering Notes

- **Selected Default:** Keep **`900` chars / `120` overlap** as the Phase 1–3 baseline (`33%` fewer chunks and `34%` faster CPU indexing on standard laptop hardware than `600/100`), while noting that dense table/specification queries achieved higher top cosine scores under `600/100` — re-evaluate against real student syllabus/regulation PDFs during formal Week 4 `POC-3`/`POC-6` calibration.
- **Model IDs:** `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite` *(re-pinned 2026-12-14 from legacy 2.5 Flash after live 404s)*, `EMBEDDING_MODEL=all-MiniLM-L6-v2`.
- **Observed Windows Gotchas:**
  1. `pymupdf==2.2` emits a `FutureWarning` when importing `fitz`; always use `import pymupdf`.
  2. `huggingface-hub==2.7.0` `hf-xet` CAS endpoint timed out on initial download; setting `HF_HUB_DISABLE_XET=1` forces reliable standard HTTPS download into `HF_HOME` (`D:\cache\huggingface`).
