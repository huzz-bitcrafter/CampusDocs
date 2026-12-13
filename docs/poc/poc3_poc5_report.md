# CampusDocs — Formal POC-3 & POC-5 Report (Phase 2)

> **Date:** 2026-12-13  
> **Branch:** `phase2/poc-formal-runs`  
> **Runner:** `scripts/run_poc_suite.py --phase 2 --out docs/poc/poc3_poc5_run_output.json`  
> **Services Under Test:** `backend/app/services/{pdf_service,chunking_service,embedding_service,vector_service}.py` (zero POC-script service duplicates)

---

## 1. Corpus & Ingestion Timings (Production Pipeline: 900/120 + `all-MiniLM-L6-v2` batch 32)

### Subject Set A (`ws_a`: `5888e325-1a44-4720-83ac-d828b0340455` — Project Engineering)
| File | Pages | Status | Chunks | Extract (ms) | Embed (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `CampusDocs_Development_Roadmap_Guide.pdf` | 15 | `ready` | 42 | `104.14` | `3165.87` |
| `CampusDocs_Project_Progress_Report.pdf` | 6 | `ready` | 16 | `16.56` | `374.71` |
| **Total** | **21** | — | **58** | — | **Total ingest: `3795.08 ms`** |

### Subject Set B (`ws_b`: `a348bc6a-579b-4a23-8536-b61143f38328` — DBMS Subject Fixtures)
| File | Pages | Status | Chunks | Extract (ms) | Embed (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `dbms_unit2_normalization.pdf` | 3 | `ready` | 3 | `11.50` | `25.80` |
| `dbms_unit4_bplus_trees.pdf` | 3 | `ready` | 3 | `11.89` | `24.09` |
| **Total** | **6** | — | **6** | — | **Total ingest: `116.22 ms`** |

### Canonical Metadata Integrity (`Architecture.md §7.2`)
- **Chunks verified in ChromaDB (`campusdocs_chunks`):** `64 / 64`
- **All 8 keys (`workspace_id`, `document_id`, `file_name`, `page_number`, `chunk_id`, `chunk_index`, `char_start`, `char_end`) intact:** **`100.0%` (`0` invalid)**

---

## 2. POC-3 — Multi-Document Retrieval Across Two Subject Sets (`top_k = 5`)

### Subject Set A Queries (`2 / 3` queries cross `>= 2` PDFs)
| Query | Latency (ms) | Hits | Distinct PDFs | Top Cosine Sim | Top Sources |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `What is the technology stack proposed for CampusDocs?` | `18.26` | 5 | **2** | `0.5549` | `Roadmap_Guide.pdf` p.1/6/7 + `Progress_Report.pdf` p.1/2 |
| `How does CampusDocs prevent cross-workspace leakage?` | `15.23` | 5 | **2** | `0.6149` | `Roadmap_Guide.pdf` p.6/7/8/11 + `Progress_Report.pdf` p.2 |
| `What are the proof-of-concept tests POC-1 through POC-8?` | `15.29` | 5 | 1 | `0.4562` | `Roadmap_Guide.pdf` p.2/5/9/11/12 |

### Subject Set B Queries (`2 / 2` queries cross `>= 2` PDFs)
| Query | Latency (ms) | Hits | Distinct PDFs | Top Cosine Sim | Top Sources |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `How do BCNF decomposition and B+ Tree leaf node pointers work in DBMS?` | `15.78` | 5 | **2** | `0.5883` | `dbms_unit4_bplus_trees.pdf` p.1/3 + `dbms_unit2_normalization.pdf` p.1/2/3 |
| `Explain normalization trade-offs alongside Strict 2PL and B+ Tree disk indexing.` | `16.51` | 5 | **2** | `0.5845` | `dbms_unit4_bplus_trees.pdf` p.1/2/3 + `dbms_unit2_normalization.pdf` p.1/2 |

---

## 3. POC-5 — Backend Workspace Isolation & Atomic Deletion Verification

| Check | Query / Action | Observed Output | Verdict |
| :--- | :--- | :--- | :---: |
| Unfiltered control (`collection.query` without `where`) | `"How do B+ Tree internal nodes store search keys and child block pointers?"` | `unfiltered_returned_ws_b_for_b_query: true` (returned both `ws_b` and `ws_a` chunks) | **CONFIRMED LEAK** |
| Workspace-A scoped (`VectorService.query_workspace`) | Same B+ Tree query scoped to `ws_a` | `filtered_ws_a_leaks_from_b: 0` | **PASS (0 leaks)** |
| Workspace-B scoped (`VectorService.query_workspace`) | `"What are the CampusDocs Gemini free-tier rules and PyMuPDF pipeline?"` scoped to `ws_b` | `filtered_ws_b_leaks_from_a: 0` | **PASS (0 leaks)** |
| Atomic document chunk cleanup (`delete_document_chunks`) | Deleted `8bb3c2f4-7fe6-493b-9ea9-93cbd0431440` (`dbms_unit2_normalization.pdf`) | `residual_vectors_after_delete: 0` | **PASS (0 vectors)** |

---

## 4. REA-Style Zero-Assumption Evidence Audit (Phase 2 Exit Gate)

Re-executed directly after final edits on `phase2/poc-formal-runs` (`2026-12-13`):

1. **Formal POC runner command:**
   `.\backend\.venv\Scripts\python.exe scripts\run_poc_suite.py --phase 2 --out docs\poc\poc3_poc5_run_output.json`
   - Observed exit code: `0`
   - Observed output summary: `64` chunks checked (`invalid_metadata_count: 0`), `multi_doc_queries: 2/3` (Set A) and `2/2` (Set B), `filtered_ws_a_leaks_from_b: 0`, `filtered_ws_b_leaks_from_a: 0`, `residual_vectors_after_delete: 0`.
2. **Backend full test & regression gate (`Rules.md §4.3`):**
   `.\.venv\Scripts\python.exe -m pytest -v` (inside `backend/`)
   - Observed result: `24 passed in 19.95s`
   - Key verified gates:
     - `tests/security/test_workspace_isolation.py::test_poc5_workspace_isolation_and_deletion_cleanup PASSED`
     - `tests/security/test_document_actions_security.py::test_document_actions_isolation_streaming_and_atomic_delete PASSED`
     - `tests/security/test_ingestion_negative_fixtures.py::test_encrypted_scanned_and_blank_pdfs_transition_to_failed_with_canonical_codes PASSED`
     - `tests/integration/test_ingestion_pipeline.py::test_upload_triggers_background_ingestion_ready_and_vectors PASSED`
     - `tests/integration/test_health_live.py::test_health_live_payload_and_schema_tables PASSED`

**REA Verdict:** **PASS** — Phase 2 exit gates (`W2–W3` in `Phases.md`) verified against production services and live database.
