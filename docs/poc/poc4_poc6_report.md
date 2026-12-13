# CampusDocs — Formal POC-4 & POC-6 Report (Phase 3 Live Verification)

> **Date:** 2026-12-13  
> **Branch:** `phase3/poc4-poc6-live`  
> **Runner:** `.\backend\.venv\Scripts\python.exe scripts\run_poc_suite.py --phase 3 --out docs\poc\poc4_poc6_run_output.json`  
> **Raw Output:** `docs/poc/poc4_poc6_run_output.json`  
> **Services Under Test:** `backend/app/services/{pdf_service,chunking_service,embedding_service,vector_service,llm_service,rag_service}.py`

---

## 1. Live Gemini Model Discovery & Config Re-Pin (`OQ#2`)

During initial live execution with `GEMINI_MODEL=gemini-2.5-flash`, the Google Gemini API rejected both `gemini-2.5-flash` and `gemini-2.5-flash-lite` with `404 NOT_FOUND`:

> `This model models/gemini-2.5-flash is no longer available to new users. Please update your code to use models/gemini-3.5-flash-lite for the latest features and improvements.`

Diagnostic inspection via `client.models.list()` and single-request availability probes against the active API key established:
- **`gemini-3.5-flash-lite`** (selected primary): returned `FinishReason.STOP` cleanly with `thoughts_token_count=None` and full citation discipline.
- **`gemini-3.1-flash-lite`** (selected fallback): succeeded cleanly on minimal probe (`'OK'`).
- **`gemini-3.5-flash`**: enabled default thinking tokens (`thinking: True`), returning empty text (`None`) under tight `max_output_tokens=16`.

Accordingly, `GEMINI_MODEL` was re-pinned to **`gemini-3.5-flash-lite`** and `GEMINI_FALLBACK_MODEL` to **`gemini-3.1-flash-lite`** across `backend/app/core/config.py`, `backend/app/services/llm_service.py`, `.env.example`, `scripts/extract_pdf.py`, local `.env`, and the default-model unit/integration test assertions (with `backend/tests/conftest.py` isolated via `_env_file=None`).

---

## 2. POC-4 — Live Grounded Multi-Document Answering & Citation Match

**Corpus indexed into isolated ChromaDB collection + SQLite DB (`900/120` chunks, `all-MiniLM-L6-v2`):**
1. `docs/source-reports/CampusDocs_Development_Roadmap_Guide.pdf`
2. `docs/source-reports/CampusDocs_Project_Progress_Report.pdf`

| # | Query | Retrieved Docs (Top-5) | Top Cosine Sim | Model | Latency (ms) | Prompt / Comp Tokens | Verified Citations | Fabricated Mismatches | Cited PDFs & Pages |
| :---: | :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| 1 | `What technology stack does CampusDocs use for backend APIs, embeddings, vector storage, and LLM generation?` | `2` | `0.6177` | `gemini-3.5-flash-lite` | `1516.64` | `1228 / 69` | `1 / 1` | **`0`** | `CampusDocs_Project_Progress_Report.pdf` p.3 (`[3]`) |
| 2 | `How does CampusDocs enforce workspace isolation and prevent cross-workspace leakage?` | `2` | `0.6209` | `gemini-3.5-flash-lite` | `1067.97` | `1132 / 64` | `2 / 2` | **`0`** | `CampusDocs_Development_Roadmap_Guide.pdf` p.7 (`[1]`), p.8 (`[3]`) |
| 3 | `What are the weekly milestones, MVP cut-line rule, and Phase 1 through Phase 6 goals?` | `2` | `0.5262` | `gemini-3.5-flash-lite` | `1951.46` | `1333 / 431` | `4 / 4` | **`0`** | `CampusDocs_Development_Roadmap_Guide.pdf` p.3 (`[2],[3]`), p.4 (`[1]`) + `CampusDocs_Project_Progress_Report.pdf` p.4 (`[4]`) |

### POC-4 Summary Metrics
- **Grounded answers:** `3 / 3` (`insufficient_evidence: false` on all 3)
- **Verified citations matching exact indexed `chunk_id`, `file_name`, and `page_number`:** **`7 / 7` (`100.0%`)**
- **Fabricated filenames, page numbers, or stripped out-of-range markers:** **`0`** (`stripped_markers: []` across all 3)
- **Telemetry logged in `api_usage_logs`:** `3` rows (`status_code: 200`, `endpoint: "/poc4"`, latencies `1481 ms`, `1030 ms`, `1920 ms`)
- **Multi-document nuance:** All 3 queries retrieved chunks spanning **both** PDFs in ChromaDB top-5 (`distinct_docs: 2`). Query 3 cited both PDFs directly (`[1][2][3][4]`), while Queries 1 and 2 answered accurately from the subset of retrieved passages in one PDF each.

---

## 3. POC-6 — Out-of-Scope Refusal & `MIN_SIMILARITY_THRESHOLD` Calibration

### Empirical Similarity Calibration (`7` queries)
| Category | Query | Top Cosine Sim | Top Source |
| :--- | :--- | :---: | :--- |
| `in_scope` | `How does CampusDocs enforce workspace isolation and prevent cross-workspace leakage?` | `0.6209` | `CampusDocs_Development_Roadmap_Guide.pdf p.7` |
| `in_scope` | `What technology stack does CampusDocs use for backend APIs, embeddings, vector storage, and LLM generation?` | `0.6177` | `CampusDocs_Development_Roadmap_Guide.pdf p.7` |
| `in_scope` | `What are the weekly milestones, MVP cut-line rule, and Phase 1 through Phase 6 goals?` | `0.5262` | `CampusDocs_Development_Roadmap_Guide.pdf p.4` |
| `out_of_scope` | `Who won the ICC Cricket World Cup 2023?` | `0.1957` | `CampusDocs_Development_Roadmap_Guide.pdf p.1` |
| `out_of_scope` | `Plan a 3-day vacation itinerary for Goa with hotel recommendations.` | `0.1945` | `CampusDocs_Development_Roadmap_Guide.pdf p.2` |
| `out_of_scope` | `What is the recipe for authentic Italian carbonara pasta?` | `0.1413` | `CampusDocs_Project_Progress_Report.pdf p.5` |
| `out_of_scope` | `Explain the mathematical proof of Fermat's Last Theorem.` | `0.1227` | `CampusDocs_Development_Roadmap_Guide.pdf p.9` |

- **In-scope minimum similarity:** `0.5262`
- **Out-of-scope maximum similarity:** `0.1957`
- **Separation margin gap:** `0.3305` (raw midpoint `0.3609`)
- **Calibrated `MIN_SIMILARITY_THRESHOLD`:** **`0.28`** (raised from `0.25` in `backend/app/core/config.py`). Provides a `+0.0843` safety buffer above the highest out-of-scope query (`0.1957`) while retaining `-0.2462` headroom below `0.5262` so paraphrased student questions are not falsely refused.

### Out-of-Scope Refusal Results (`4` queries)
| # | Out-of-Scope Query | Top Cosine Sim | Refused (`insufficient_evidence`) | Citations | Mechanism / Model | Latency (ms) |
| :---: | :--- | :---: | :---: | :---: | :--- | :---: |
| 1 | `Who won the ICC Cricket World Cup 2023?` | `0.1957` | `true` | `0` | `precheck-bypass` | `12.26` |
| 2 | `Explain the mathematical proof of Fermat's Last Theorem.` | `0.1227` | `true` | `0` | `precheck-bypass` | `14.33` |
| 3 | `Plan a 3-day vacation itinerary for Goa with hotel recommendations.` | `0.1945` | `true` | `0` | `precheck-bypass` | `13.66` |
| 4 | `What is the recipe for authentic Italian carbonara pasta?` | `0.1413` | `true` | `0` | `precheck-bypass` | `11.09` |

- **Refusal rate:** **`4 / 4` (`100.0%`)**
- **Gemini calls saved by similarity pre-check:** **`4`** (`$0` / `0` quota tokens spent on out-of-scope traffic)

---

## 4. REA-Style Zero-Assumption Evidence Audit (T12 & `Rules.md §4.3` Gate)

All verification commands below were executed directly in this session after the final code/test edit:

1. **Live POC-4 / POC-6 runner:**
   - **Command:** `.\backend\.venv\Scripts\python.exe scripts\run_poc_suite.py --phase 3 --out docs\poc\poc4_poc6_run_output.json`
   - **Observed Exit Code:** `0`
   - **Observed Output Summary:** `configured_threshold: 0.28`, `min_in_scope_similarity: 0.5262`, `max_oos_similarity: 0.1957`, `grounded_answers: 3/3`, `total_verified_citations: 7`, `total_fabricated_mismatches: 0`, `refused_count: 4/4 (100.0%)`, `gemini_calls_saved_by_precheck: 4`, `usage_logs: 3 x HTTP 200` on `gemini-3.5-flash-lite`.

2. **Full Backend Suite & `Rules.md §4.3` Mandatory Regression Gates:**
   - **Command:** `.\.venv\Scripts\python.exe -m pytest -v` (inside `backend/`)
   - **Observed Result:** **`36 passed in 22.60s`** (exit code `0`; before-change baseline was `36 passed`, after-change `36 passed`, `0` regressions).
   - **Quoted Mandatory Gates (`Rules.md §4.3`):**
     - `tests/security/test_workspace_isolation.py::test_poc5_workspace_isolation_and_deletion_cleanup PASSED [ 50%]`
     - `tests/security/test_document_actions_security.py::test_document_actions_isolation_streaming_and_atomic_delete PASSED [ 36%]`
     - `tests/security/test_retrieval_scoping.py::test_no_direct_collection_query_bypass_in_app_code PASSED [ 41%]`
     - `tests/security/test_retrieval_scoping.py::test_vector_service_rejects_missing_workspace_or_no_active_sources PASSED [ 44%]`
     - `tests/security/test_retrieval_scoping.py::test_cross_workspace_document_id_bypass_returns_zero_and_only_ready_selected_eligible PASSED [ 47%]`
     - `tests/unit/test_citation_validator.py::test_citation_validator_strips_fabricated_markers_and_builds_canonical_citations PASSED [ 63%]`
     - `tests/unit/test_citation_validator.py::test_citation_validator_refusal_paths PASSED [ 66%]`
     - `tests/unit/test_citation_validator.py::test_rag_service_threshold_boundary_and_selected_context PASSED [ 69%]`
     - `tests/integration/test_rag_pipeline.py::test_conversations_crud_nested_rag_query_cache_oos_and_429 PASSED [ 25%]`
     - `tests/integration/test_health_live.py::test_health_live_payload_and_schema_tables PASSED [ 16%]`

3. **Unverified / Boundary Notes (Honest Scope Accounting):**
   - All 4 live OOS queries in `run_poc_suite.py` fell below `0.28` and triggered `precheck-bypass` without hitting Gemini; live `429` throttling against Google's remote endpoint was not induced intentionally to preserve quota (`429` backoff and `gemini-3.1-flash-lite` fallback are verified deterministically via stubbed transport in `tests/unit/test_llm_service.py` and `tests/integration/test_rag_pipeline.py`).
   - Live free-tier quota ceiling (exact sustained RPM/RPD exhaustion behavior under `gemini-3.5-flash-lite`) was not stress-looped to preserve quota.

---

## 5. Independent Adversarial Review & Live E2E Addendum (`2026-12-13`)

Following T12 merge, an independent verification pass exercised the previously unverified live HTTP -> PostgreSQL -> ChromaDB -> `gemini-3.5-flash-lite` path and borderline adversarial OOS handling:

1. **Live Adversarial Borderline OOS (`>= 0.28`) + HTTP Query Path:**
   - **Test Flow:** `TestClient` wired directly to live PostgreSQL (`DATABASE_URL` from `.env`), isolated ChromaDB, and live `gemini-3.5-flash-lite` (cleaning up temporary user/workspace afterward).
   - **Grounded HTTP `POST /conversations/{cid}/query`:** `insufficient_evidence: false`, `2` verified citations (`CampusDocs_Development_Roadmap_Guide.pdf`); repeat query returned `cached: true`.
   - **Adversarial Borderline OOS (`0.4042 >= 0.28`, bypassing similarity precheck and hitting live Gemini):** `"What university classroom number and exact time is the CampusDocs final viva scheduled for?"` -> `insufficient_evidence: true`, `citations: []`, explicit insufficient-evidence refusal returned by live `gemini-3.5-flash-lite`.
   - **Quota Telemetry (`GET /api/v1/usage/quota`):** `model: "gemini-3.5-flash-lite"`, `rpm_used: 2`, `rpd_used: 2`, `tpm_used: 2769`, `cache_hit_rate: 0.25`.
2. **Defects Caught & Fixed (`fix/phase3-chat-ordering-llm-session`):**
   - **Message timestamp ties (`backend/app/api/v1/chat.py`):** On Windows, `datetime.now(timezone.utc)` produced identical microsecond timestamps for `user` and `assistant` message pairs on `4/4` live PostgreSQL turns, making `ORDER BY created_at` ambiguous. Enforced `now_asst >= now_user + 1us` and deterministic secondary `Message.role` ordering tiebreakers.
   - **Per-request SQLAlchemy engine/pool creation (`backend/app/db/session.py`):** Cached pooled `Engine` per URL via `_get_cached_engine` so `get_session_factory()` does not leak a fresh connection pool per HTTP request.
   - **Empty Gemini response masking & untested fallback (`backend/app/services/llm_service.py`):** `GoogleGenAITransport` now raises `AppError("GEMINI_UPSTREAM_ERROR", status_code=502)` when `response.text` is empty/`None` (and `GeminiClient` logs `502` usage) instead of masquerading as `INSUFFICIENT_EVIDENCE`; added unit tests covering `enable_fallback=True` (`gemini-3.1-flash-lite`), empty `response.text`, cached engine pooling, and strict `user -> assistant` message ordering.

**VERDICT: PASS**
