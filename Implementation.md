# CampusDocs implementation log

Updated 2026-12-23. [PR #41](https://github.com/huzz-bitcrafter/CampusDocs/pull/41) merged at `e5ce1ab`. The [workspace gap review](docs/specs/workspace-gap-review.md) and [C-01 verification](docs/poc/workspace-foundation.md) cover [PR #42](https://github.com/huzz-bitcrafter/CampusDocs/pull/42), squash-merged at `4b1836a`. The configured PostgreSQL database is at `8ab394f27c61` with nine application tables. The phase summaries below describe earlier checkpoints.

| Milestone | Delivery | Evidence |
| --- | --- | --- |
| C-01 | Workspace data model, additive migration, PR #42 | [Foundation](docs/poc/workspace-foundation.md) |
| C-02 | Owner-scoped Spaces, Private, page actions, Files, persistent layouts and authenticated deep links, [PR #43](https://github.com/huzz-bitcrafter/CampusDocs/pull/43) at `8c19ae1` | [Workspace shell](docs/poc/workspace-shell.md) |
| C-03 | Home, typed page creation, recently visited, UTF-8 TXT and Markdown sources | [Home and text checks](docs/poc/home-text-sources.md) |


---

## 1. Executive Status Summary

| Phase | Spec Window (`Phases.md`) | Status | PRs | Key Verification Outcome |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 1 — Project Foundation & Walking Skeleton** | `W1: 30 Nov – 6 Dec 2026` | **COMPLETE** | `#1–#3` | Repo published, frozen UI baseline (`48` files), `POC-1..3` / early `POC-5`, FastAPI scaffold (`12` pytest) |
| **Phase 2 — Workspace & Document Management** | `W2–W3: 7 – 20 Dec 2026` | **COMPLETE** | `#4–#9` | Alembic `8`-table schema, PDF validation (`202` `{uploaded, rejected}`), PyMuPDF + `900/120` chunking + `all-MiniLM-L6-v2` + ChromaDB ingestion, `?access_token=` streaming, atomic deletion (`0` residual vectors), customization/cover upload, formal `POC-3` & `POC-5` |
| **Phase 3 — Production RAG Pipeline & Gemini Guardrails** | `W4–W5: 21 Dec 2026 – 3 Jan 2027` | **COMPLETE** | `#10–#19` | Unconditional `$and` workspace + active-doc scoping + AST guard, rate-limited/cached `GeminiClient` + telemetry, `CitationValidator`, nested `QueryResponse`, `/usage/quota`, Vitest migration, spec contract sync, live `POC-4`/`POC-6`, hardening |
| **Phase 4 — Frontend–Backend Integration & Core MVP** | `W5–W6: 28 Dec 2026 – 10 Jan 2027` | **COMPLETE** | `#20–#28` | OpenAPI audit (`24/24`), live `VITE_USE_MOCK_API="false"` UI verified across `T2–T7` in Chrome, `Downloads\campusdocs` catalog parity (`13` workspaces, `16` grounded chats), W6-Exit MVP Demo **`9/9 PASS`**, `Guide Table 4` baselines (`42` pytest, `15` Vitest, `0` `tsc` errors) |
| **Phase 5 — Voice Interaction, Audio Overviews & Explainer Video** | `W7–W8: 11 – 24 Jan 2027` | **COMPLETE** | `#30–#38` | `T0` singletons (`3573724`), Piper TTS (`e46a407`), `/audio-overview` (`fd8340f`), Pillow+FFmpeg MP4 (`2071f19`), media routes `28/28` (`f919494`), T6 frontend wiring (`72a8998`, PR #35), audio/studio stabilization (`0afaa1b`, PR #36), web-quality/a11y (`0a4205e`, PR #37), `POC-7`/`POC-8` & default demo seed (`PR #38`) |

> **Schedule Window Errata (`docs/specs/Phases.md` alignment):** Phase names and exact spec windows above match the headings in `docs/specs/Phases.md` (`Phase 5` was previously mislabeled `W6–W8` here and is corrected to `W7–W8: 11 – 24 Jan 2027`). Per `Phases.md`, `W5` (`28 Dec – 3 Jan`) intentionally overlaps Phase 3's final backend/RAG tasks with Phase 4's UI shell start, and `W8` (`18 – 24 Jan`) overlaps Phase 5 video completion with Phase 6 hardening; in actual execution, Phase 4 ran sequentially after Phase 3 PRs merged (`#20–#28`), and Phase 5 follows on `W7–W8`.

---

## 2. Verified pull requests and commits

Every task landed on an isolated branch (`phase<N>/<slug>`), passed tests, and merged via solo PR to `main` per `Rules.md §5.4`:

### Baseline (`PR #1–#3`)
| PR | Branch | Feature SHA | Merge SHA | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `#1` | `docs/repo-publication` | `b4def7a` | `e3111cb` | Published `README.md`, operations guides, solo-mode `Rules.md §5.1` on top of initial commit `ae72dac` |
| `#2` | `docs/memory-update` | `2853b16` | `6d9abad` | Recorded repo publication & branch protection state in `Memory.md` |
| `#3` | `phase2/backend-scaffold` | `984a72a`, `6f71d05`, `516fe6c`, `6211e46` | `b5be71c` | Merged W1 walking skeleton (`scripts/extract_pdf.py`), FastAPI scaffold, initial `12` tests |

> **Pre-PR Original History Footnote (`48082be`):** Commit `48082be` (`chore(phase1): add backend requirements.txt and root .env.example`, authored before branch protection/PR workflow on top of initial commit `ae72dac`, along with `69df27d` `poc(rag): add POC-1..4 walking skeleton and empirical run outputs`) landed directly in the initial repository setup before `PR #1–#3` and is therefore omitted from the PR-numbered table rows above.

### Phase 2 & Phase 3 (`PR #4–#19`)
| PR | Task / Branch | Feature SHA | Merge SHA | Verified Tests & Deliverables |
| :--- | :--- | :--- | :--- | :--- |
| `#4` | **Step 0** `phase2/env-bringup` | `003f90b` | `dfe5e22` | Alembic init + initial migration `1a02dde1e998` (`8` tables, `ON DELETE CASCADE`, unique `(document_id, page_number)`, `JSONB`); added `backend/tests/integration/test_health_live.py` (`13/13` pytest) |
| `#5` | **T1** `phase2/upload-validation` | `1166e3f` | `9548276` | `POST /workspaces/{wid}/documents`: ownership, `< 50` doc limit (`WORKSPACE_LIMIT_REACHED`), `.pdf` ext + `application/pdf` MIME + `%PDF-` magic header + `<= 25 MB` (`FILE_TOO_LARGE`) + `0`-byte (`PDF_EMPTY`) + SHA-256 + UUID disk path → `202` `{uploaded, rejected}` (`15/15` pytest) |
| `#6` | **T2** `phase2/ingestion-pipeline` | `7636499` | `80bb7ba` | `BackgroundTasks` pipeline (`pending→extracting→indexing→ready\|low_quality_warning\|failed`); `PdfService` header/footer strip & `PDF_ENCRYPTED`/`PDF_SCANNED_NO_TEXT`/`PDF_EMPTY`; `ChunkingService` (`900/120`); `EmbeddingService` (`all-MiniLM-L6-v2`, batch `32`); `VectorService` (`campusdocs_chunks`, cosine) (`22/22` pytest) |
| `#7` | **T3** `phase2/document-actions` | `ad8033f` | `7a1a033` | `PATCH .../documents/{did}` (`is_selected`), `GET .../pages/{page}` (`DocumentPageContent`), `GET .../file` (Bearer or `?access_token=`), atomic `DELETE` removing DB + file + Chroma vectors (`23/23` pytest) |
| `#8` | **T4** `phase2/workspace-customization` | `e095ed5` | `3ba9205` | Migration `e8b21f9d3f06` (`6` customization columns), `PATCH /workspaces/{wid}`, `POST .../cover` (magic-byte/size check), `GET .../media` & `?asset=cover` streaming, computed `doc_count`/`max_docs` (`24/24` pytest) |
| `#9` | **T5** `phase2/poc-formal-runs` | `c4db709` | `14acfc1` | Formal `POC-3`/`POC-5` via real services in `scripts/run_poc_suite.py --phase 2` + `docs/poc/poc3_poc5_report.md` (`64/64` chunks `100%` metadata, `0` leaks, `0` residual vectors) |
| `#10` | **T6** `phase3/retrieval-scoping` | `2a72d1f` | `0f7689f` | Enforced `$and` `{workspace_id, document_id: {$in: active_ids}}` inside `VectorService.query_workspace`, `400 NO_ACTIVE_SOURCES`, AST bypass guard in `test_retrieval_scoping.py` (`27/27` pytest) |
| `#11` | **T7** `phase3/gemini-client` | `03d31b5` | `c1babe6` | `GeminiClient` (`15 RPM` / `250k TPM` sliding window, 3 retries `1s→2s→4s + jitter`, `Retry-After` honor → `429 GEMINI_RATE_LIMITED`), `5,000`-char / `4`-turn cap, DB cache migration `cece6c217eb6` (`query_cache_key`, `cached`, `helpful`), `api_usage_logs` (`31/31` pytest) |
| `#12` | **T8** `phase3/rag-citation-validator` | `4ed5f6a` | `6031f1e` | `RagService` + `CitationValidator` (`[n]` mapping, invalid marker stripping, refusal on `< MIN_SIMILARITY_THRESHOLD` or model `INSUFFICIENT_EVIDENCE`, `selected_context` actions `Explain`/`Summarise`/`Key Points`) + `docs/poc/t8_rag_citation_audit.md` (`34/34` pytest) |
| `#13` | **T9** `phase3/conversations-query` | `d499ab4` | `f8c6e05` | `GET/POST/DELETE /conversations`, `GET /messages`, `POST /query` returning exact nested `{user_message, assistant_message, cached}` (`35/35` pytest) |
| `#14` | **T10** `phase3/usage-quota` | `9083941` | `36b3041` | `GET /api/v1/usage/quota` computing live `rpm/rpd/tpm`, `cache_hit_rate`, `last_429_at` from `api_usage_logs` + limiter (`36/36` pytest) |
| `#15` | **T11** `test/vitest-raglogic` | `ca76380` | `8598f2c` | Migrated `frontend/src/utils/ragLogic.test.ts` from `node:test` to `vitest` (`7/7` Vitest passed, `tsc` `0` errors) |
| `#16` | `docs/contract-sync` | `e1245b7` | `f31e4e2` | Synced `Architecture.md` (§4/§8) with frozen contract (`C1` nested query, `C2` explainer body & `?access_token=`, `C5` Pillow slides, `C9` persistent volume, `C10` branch note) |
| `#17` | **T12** `phase3/poc4-poc6-live` | `ebf5383`, `67a6978` | `f1173a8` | Live Gemini API testing revealed `404` on `gemini-2.5-flash`; re-pinned `GEMINI_MODEL=gemini-3.5-flash-lite` (fallback `gemini-3.1-flash-lite`), calibrated `MIN_SIMILARITY_THRESHOLD=0.28`, recorded `POC-4`/`POC-6` in `docs/poc/poc4_poc6_report.md` |
| `#18` | `docs/memory-phase2-3` | `8878528` | `a1a8a59` | Updated `Memory.md` Phase 1–3 ledger & Phase 4 handoff |
| `#19` | `fix/phase3-chat-ordering-llm-session` | `7d42c3c` | `7e4d594` | Enforced monotonic `user`/`assistant` `created_at` ordering on Windows, cached SQLAlchemy `Engine` in `session.py`, added `502 GEMINI_UPSTREAM_ERROR` on empty `response.text`, tested fallback model + adversarial `>=0.28` refusal (`39/39` pytest) |

### Phase 4 (`PR #20–#28` + Handoff PR)
| PR | Task / Branch | Feature SHA | Merge SHA | Verified Tests & Deliverables |
| :--- | :--- | :--- | :--- | :--- |
| `#20` | **T0** `phase4/contract-audit` | `8b5729a` | `aec6c12` | Built `scripts/contract_audit.py` + `docs/poc/phase4_contract_audit.md` (`19` OpenAPI paths, `24/24` Phase-4 routes matched); updated `client.ts` (`?access_token=`, cover URL origin resolution/stripping, `401` token cleanup, `STUDY101` auto-bootstrap) + `client.test.ts` (`+4`, `11/11` Vitest); `workspaces.py` icon auto-rotation & OpenAPI `/media` typing; synced `gemini-3.5-flash-lite` across specs & committed refreshed `README.md` + `docs/operations/CampusDocs_Verification_Report.md` (§9) |
| `#21` | **T1** `phase4/live-env` | `2d82537` | `a6b67d0` | Created gitignored `frontend/.env.local` (`VITE_USE_MOCK_API="false"`, `VITE_API_BASE_URL="http://localhost:8000/api/v1"`), verified `:3000` & `:5173` CORS preflight (`test_cors_preflight_allows_localhost_3000_and_5173`, `40/40` pytest), created `docs/poc/phase4_live_verification.md` |
| `#22` | **T2** `phase4/auth-live` | `292f3e2` | `62a7016` | Verified live Chrome register → auto-login → `localStorage` JWT reload retention → `409 AUTH_EMAIL_EXISTS` / `401 AUTH_UNAUTHORIZED` UI alerts → expired-JWT redirect; added `backend/tests/integration/test_auth_live.py` (`41/41` pytest) |
| `#23` | **T3** `phase4/workspaces-live` | `52601b6` | `1651a03` | Verified 8 `WorkspaceIconKey` icons, cover image upload + magic-byte spoof rejection, `custom_summary`, Featured cards & `Subject archives`, disposable cascade delete (`0` PG/Chroma residuals), `test_workspace_cascade.py`; scanned `C:\Users\User\Downloads\campusdocs`, authored `scripts/seed_demo_workspaces.py`; resolved false `INSUFFICIENT_EVIDENCE` on generic fallback prompts via `_OVERVIEW_QUERY_RE` retrieval anchoring in `rag_service.py` + `llm_service.py` (`+1` unit subtest assertions, `42/42` pytest) |
| `#24` | **T4** `phase4/upload-live` | `b070870` | `ee7708e` | Logged live `202` mixed-batch rejections (`UNSUPPORTED_FILE_TYPE`), timestamped `pending→extracting→indexing→ready\|low_quality_warning\|failed` polling (`PDF_ENCRYPTED`, `PDF_SCANNED_NO_TEXT`, `PDF_EMPTY`), `is_selected` scoping (`400 NO_ACTIVE_SOURCES`), `0` Chroma/PG/disk residuals on delete, and Chrome `DocumentsManagerPage` UI (`42/42` pytest, `11/11` Vitest) |
| `#25` | **T5** `phase4/viewer-citations-live` | `8a5810a` | `618fb91` | Verified `GET .../pages/{n}` `DocumentPageContent` rendering, `?access_token=` `200 application/pdf` new-tab viewer + `401` rejection, cross-doc `[n]` citation jump + highlight banner + `SelectionQuickBar` `Explain` grounded query (`42/42` pytest, `11/11` Vitest) |
| `#26` | **T6** `phase4/chat-live` | `1ee4a0e` | `d2de725` | Verified live Chrome conversation search, create, auto-rename, nested `QueryResponse`, `Cached hit` badge, OOS `INSUFFICIENT_EVIDENCE` card, and Voice STT/TTS diagnostics; added `frontend/src/api/chatGuardrails.test.tsx` (`429 GEMINI_RATE_LIMITED` cooldown banner & `502 GEMINI_UPSTREAM_ERROR` toast branches + `[n]` TTS stripping; `14/14` Vitest) |
| `#27` | **T7** `phase4/quota-media` | `3ab3388` | `5b89a19` | Verified live `/api/v1/usage/quota` telemetry in `SettingsModal`; implemented pre-fetch `"will be available in Phase 5."` guard in `client.ts` for `generateAudioOverview`, `createExplainerVideo`, and `getMediaArtifact` (`0` HTTP `404`s in Chrome); updated `client.test.ts` (`15/15` Vitest) & `phase4_contract_audit.md` |
| `#28` | **T8** `phase4/mvp-demo` | `bd37300` | `5a0174d` | Executed & logged W6-Exit MVP Demo (`9/9 PASS`, `docs/poc/phase4_mvp_demo.md`), `Guide Table 4` baselines (`docs/poc/phase4_baseline.md`), `POC-2..6` & `contract_audit.py` regressions, updated `README.md` status badge (`Phase 4 complete`) & `Memory.md` (`42/42` pytest, `15/15` Vitest) |
| **Handoff** | `docs/phase4-implementation-handoff` | `18ae7cd` | `18ae7cd` | Extended `scripts/seed_demo_workspaces.py` to prune stale pre-fix `EC302` error chat and seed grounded formula chats across `EC302`, `EC404`, `MA202`, `EC701` (`16/16` grounded stored chats); added `Implementation.md` (`42/42` pytest, `15/15` Vitest) |

### Phase 5 & Final Stabilization (`PR #30–#38`)
> **PR Numbering Reconciliation:** Original Phase 5 plan allocated `#35` to `T5` (`POC-7`/`POC-8`) and `#36` to `T6` (frontend wiring). In actual execution, `T6` merged first as **`PR #35`** (`72a8998`), followed by the final quality/audio stabilization PRs (**`#36`**, **`#37`**) and formal `POC-7`/`POC-8` + close-out (**`#38`**).

| PR | Task / Branch | Merge SHA | Verified Tests & Deliverables |
| :--- | :--- | :--- | :--- |
| `#30` | **T0** `phase5/perf-singleton` | `3573724` | Process-wide `VectorService` / `EmbeddingService` singletons, `docs/poc/phase5_baseline.md` |
| `#31` | **T1** `phase5/tts-service` | `e46a407` | `audio_service.py` Piper CLI wrapper (`22.05 kHz` WAV), `PIPER_*` config, `/health` `piper` field |
| `#32` | **T2** `phase5/audio-overview` | `fd8340f` | `POST /api/v1/workspaces/{wid}/messages/{mid}/audio-overview` with caching & workspace isolation |
| `#33` | **T3** `phase5/explainer-service` | `2071f19` | `video_service.py` (`Pillow` `1280×720` slides + Piper + FFmpeg H.264/AAC MP4) |
| `#34` | **T4** `phase5/media-routes` | `f919494` | `POST /explainer-videos`, `GET /media/{aid}`, `GET /media/{aid}/download` (`Range 206`), `contract_audit.py` **`28/28`** |
| `#35` | **T6** `phase5/frontend-wiring` | `72a8998` | Lifted Phase-5 guard in `client.ts`, wired live media components + 4 authorized micro-fixes (`19` Vitest) |
| `#36` | `fix/audio-playback-studio-crash` | `0afaa1b` | Audio stabilization (`AudioPlaybackController` seq guard, `35ms` post-cancel yield, sentence chunking, replay after stop, `not-allowed` short-circuit, `resume()` guard, `<video>` self-pause fix), `useVoiceInput` `90ms` drain, `StudioDrawer`/`NotebookStudioPanel` `explainer_video` filter, `ExplainerVideoCard` crash guard + `getSlideDurationMs` + unmount guard, `AudioOverviewPlayer` `1.0x` AA contrast (`28` Vitest) |
| `#37` | `fix/web-quality-and-ui-consistency` | `0a4205e` | Zero AuthPage `401`/`favicon` `404`, shared `splitBoldMarkdownRuns`, singular `PDF`/`source` grammar, `<main>`/`autoComplete`, `DarkIconRail` badge isolation, AA contrast across split view/PDF header/footer, `toggleQueueRef` + `handleBulkSelect` coordination (`32` Vitest) |
| `#38` | `docs/phase5-closeout-and-default-demo-seed` | `9d09d74` | `docs/poc/poc7_voice_report.md`, `docs/poc/poc8_explainer_report.md`, `docs/poc/phase5_w7_w8_demo.md`, default `scripts/seed_demo_workspaces.py` account (`qa.audit+chrome@campusdocs.local` / `TestPass123!`), updated `Memory.md` & `Implementation.md` (`53` pytest, `32` Vitest) |
| [#39](https://github.com/huzz-bitcrafter/CampusDocs/pull/39) | `feat/launch-videos-and-brand` | `1709ac3` | Integrated both launch films and the shared notebook logo. |
| [#40](https://github.com/huzz-bitcrafter/CampusDocs/pull/40) | `docs/launch-controls-star-card` | `0010021` | Added the full silent widescreen preview, film controls, QR code and animated study illustrations. |
| [#41](https://github.com/huzz-bitcrafter/CampusDocs/pull/41) | `fix/piper-audio-overviews` | `e5ce1ab` | Live Piper playback, grounded Studio summaries, narrator selection and recovery. [POC-7](docs/poc/poc7_voice_report.md) recorded 61 backend tests, 53 frontend tests and 30 API routes. |

---

## 3. Architecture & Key Code Changes Implemented

### Backend (`backend/app/`, `backend/alembic/`, `backend/tests/`)
- **Core & Database:**
  - `backend/app/core/config.py`, `security.py`, `errors.py`: Pydantic-settings failing loudly on missing secrets, PyJWT Bearer (`60m` access / `7d` refresh + `?access_token=` streaming support), pwdlib hashing, canonical `{"error": {"code", "message", "details?"}}` envelope matching `AppErrorPayload`.
  - `backend/app/db/models.py` & `session.py`: `User`, `Workspace`, `Document`, `DocumentPage`, `Conversation`, `Message`, `MediaArtifact`, `ApiUsageLog` with `ON DELETE CASCADE`; cached SQLAlchemy `Engine` pool per `DATABASE_URL` (`test_errors.py`).
  - **Migrations (`backend/alembic/versions/`):**
    1. `1a02dde1e998_initial_schema_users_workspaces_.py`
    2. `e8b21f9d3f06_add_workspace_customization_columns.py`
    3. `cece6c217eb6_add_cached_and_helpful_columns_to_.py`
- **Services (`backend/app/services/`):**
  - `storage_service.py`: UUID-based private disk storage (`data/uploads/`, `data/media/`), `.pdf`/image magic-byte & size checks (`<= 25 MB` PDF, valid PNG/JPEG/WEBP cover).
  - `pdf_service.py`: PyMuPDF extraction (`import pymupdf`), detects `PDF_ENCRYPTED`, `PDF_EMPTY`, `PDF_SCANNED_NO_TEXT` (`avg_chars < 30` with images/zero text), flags `low_quality_warning` (`> 30%` sparse `< 50`-char pages), strips repeated header/footer lines (`>= 50%` page freq on `>= 3` pages), control chars, and hyphenated wraps.
  - `chunking_service.py`: Deterministic `900` chars / `120` overlap producing canonical chunk IDs `{document_id}_p{page}_c{idx}` and complete metadata.
  - `embedding_service.py`: Local `all-MiniLM-L6-v2` (384-d L2-normalized vectors, `batch_size=32`, `HF_HUB_DISABLE_XET=1`).
  - `ingestion_service.py`: FastAPI `BackgroundTasks` orchestrator updating `status` & `indexing_progress` (`0 -> 20 -> 55 -> 100`) and writing `document_pages` + ChromaDB vectors.
  - `vector_service.py`: Single legal retrieval entry `VectorService.query_workspace(...)` unconditionally enforcing `where={"$and": [{"workspace_id": wid}, {"document_id": {"$in": active_ids}}]}` over `status IN ('ready', 'low_quality_warning') AND is_selected=True`.
  - `llm_service.py`: `GeminiClient` with sliding-window limiter (`15 RPM`, `250,000 TPM`), 3-retry exponential backoff honoring `Retry-After` → `429 GEMINI_RATE_LIMITED`, empty-text `502 GEMINI_UPSTREAM_ERROR`, primary `gemini-3.5-flash-lite` + `gemini-3.1-flash-lite` fallback, `5,000`-char / `4`-turn prompt cap, SHA-256 `query_cache_key`, and `api_usage_logs` telemetry; updated `SYSTEM_GROUNDED_INSTRUCTION` so partial/overview course queries synthesize grounded answers while refusing ungrounded outside topics.
  - `rag_service.py`: Orchestrates active-doc lookup, PostgreSQL cache lookup, overview-query detection (`_OVERVIEW_QUERY_RE` anchoring broad formula/summary/viva queries to active doc filename stems while preserving `MIN_SIMILARITY_THRESHOLD = 0.28` precheck bypass for standard & out-of-scope queries), `CitationValidator` (`[n]` bracket normalization & fabricated-marker stripping), and `selected_context` quick actions (`Explain`, `Summarise`, `Key Points`).
- **API Routes (`backend/app/api/v1/`):**
  - `health.py`: `GET /api/v1/health` (live DB/Chroma/`ffmpeg`/Gemini checks), `GET /api/v1/usage/quota`.
  - `auth.py`: `POST /auth/register`, `/login`, `/refresh`, `/logout`, `GET /auth/me`.
  - `workspaces.py`: Full CRUD + customization (`PATCH`), cover upload (`POST .../cover`), media listing & `?asset=cover` streaming (`GET .../media`), `icon` auto-rotation across all 8 keys, server-side `access_token` stripping, computed `doc_count`/`max_docs`.
  - `documents.py`: `POST /workspaces/{wid}/documents` (`202` mixed batch), `GET` list, `PATCH` (`is_selected`), `GET .../pages/{page}` (`DocumentPageContent`), `GET .../file` (Bearer + `?access_token=`), `DELETE` (atomic DB + disk + Chroma cleanup).
  - `chat.py`: `GET/POST/DELETE /conversations`, `GET .../messages`, `POST .../query` (nested `QueryResponse`, microsecond monotonic timestamps, auto-title on first query, helpful rating).

### Frontend Contract Glue & Tests (`frontend/src/`)
Per Prompt 3's frozen-UI constraint, **zero UI components, pages, hooks, or `types/api.ts` files were modified** across Phase 4:
- **`frontend/src/api/client.ts`** (`PR #20`, `PR #27`):
  - Appends `?access_token=` on `getDocumentFileUrl` & `getMediaDownloadUrl`; resolves & strips `access_token` on `cover_image_url`.
  - Auto-provisions starter `STUDY101` (`General Coursework`) if `GET /workspaces` returns `[]` after fresh registration (`App.tsx:541` gate).
  - Clears `localStorage` JWT automatically on non-login `401` and inside `logout()`.
  - Short-circuits `generateAudioOverview`, `createExplainerVideo`, and `getMediaArtifact` when `!USE_MOCK_API` with `"will be available in Phase 5."` `CampusDocsApiError` (`0` HTTP `404`s).
- **Frontend Test Suites:**
  - `frontend/src/utils/ragLogic.test.ts` (`PR #15`): `7` tests migrated to Vitest.
  - `frontend/src/api/client.test.ts` (`PR #20`, `#27`): `5` tests covering streaming tokens, cover hydration/stripping, empty-workspace starter bootstrap, `401` token cleanup, live `/usage/quota` & `/media`, and Phase-5 media short-circuiting.
  - `frontend/src/api/chatGuardrails.test.tsx` (`PR #26`): `3` tests injecting HTTP `429 GEMINI_RATE_LIMITED` & `502 GEMINI_UPSTREAM_ERROR` via `apiClient.queryConversation` + `renderToStaticMarkup(<ChatPanel />)` asserting the cooldown banner, friendly error path, `input_mode: "voice"` payload, `insufficient_evidence` card, `cached` badge, and `[n]` TTS marker stripping.

---

## 4. `C:\Users\User\Downloads\campusdocs` Parity & Live Seeded Demo State

Scanned `C:\Users\User\Downloads\campusdocs\src` via `/reverse-engineer-anything` (`analyze_javascript_application`: `47` JS/TS files, `57,851` AST nodes) and aligned the live database & ChromaDB via [scripts/seed_demo_workspaces.py](file:///c:/Users/User/Desktop/3skills%20Projects/3skill%20Project%201/CampusDocs/scripts/seed_demo_workspaces.py) (zero committed binaries/hardcoded answers per `Rules.md §6`):

- **Live Demo Account Preserved (`t2_auth_941723@campus.edu`):**
  - **Default (`1`):** `General Coursework` (`STUDY101`, `scroll`) — `3` PDFs (`CampusDocs_Formulas_and_Definitions.pdf`, `CampusDocs_Development_Roadmap_Guide.pdf`, `CampusDocs_Project_Progress_Report.pdf`) + `1` grounded chat (`5` citations).
  - **Featured (`4`, `is_featured=True`):**
    1. `Computer Networks & TCP/IP Reference Pack` (`CS302`, `scroll`, `ECE Dept · Prof. Nair`, `networks`, linked → `CS302`) — `2` PDFs
    2. `DBMS Internals & Transaction Recovery` (`CS304`, `matrix`, `IEEE Computer Society`, `dbms`, linked → `CS304`) — `3` PDFs
    3. `Digital Signal Processing Complete Notes` (`EC501`, `waveform`, `MIT OpenCourseWare`, `dsp`, linked → `CS302`) — `2` PDFs
    4. `Operating Systems Kernel & Memory Syllabus` (`CS306`, `clapper`, `GATE CS Archive`, `os`, linked → `CS306`) — `3` PDFs
  - **Recent (`8`, covering all `8` `WorkspaceIconKey` values):**
    1. `ECE Semester 4` (`EC401`, `scroll`, linked → `CS302`) — `1` PDF, `1` grounded chat (`2` citations)
    2. `6th Semester — Computer Networks` (`CS302`, `satellite`) — `6` PDFs matching `mockData.ts` (`Unit3_TCP.pdf` `8p`, `Lecture06_CongestionControl.pdf` `6p`, `Unit2_DataLink_Framing.pdf` `5p`, `LabManual_Wireshark.pdf` `4p`, `Midterm_QuestionBank.pdf` `4p` `low_quality_warning`, `Scanned_Handwritten_Notes.pdf` `failed`/`PDF_SCANNED_NO_TEXT`) + `4` grounded chats (`1–2` citations each) + `2` user OOS test chats preserved
    3. `DBMS & SQL Query Optimization` (`CS304`, `rocket`) — `4` PDFs (`Unit2_Normalization_BCNF.pdf` `5p`, `Lecture09_BPlus_Trees.pdf` `4p`, `SQL_Transactions_ACID.pdf` `4p`, `Locked_ExamKey_2025.pdf` `failed`/`PDF_ENCRYPTED`) + `3` grounded chats (`1–3` citations each)
    4. `(EXAM READY ANS) Operating Systems` (`CS306`, `matrix`) — `3` PDFs (`Unit4_Deadlocks_Bankers.pdf` `4p`, `Virtual_Memory_Paging.pdf` `4p`, `CPU_Scheduling_Algos.pdf` `4p`) + `3` grounded chats (`1–5` citations each, including Banker's Safety Algorithm & Belady's Anomaly)
    5. `Explainer Video & Viva Prep` (`EC701`, `clapper`, linked → `CS302`) — `3` PDFs + `1` grounded chat (`5` citations)
    6. `Digital Electronics` (`EC302`, `circuit`, `is_archived=True`, linked → `CS302`) — `1` PDF + `1` grounded chat (`2` citations)
    7. `Signals & Systems` (`EC404`, `waveform`, `is_archived=True`, linked → `CS304`) — `2` PDFs + `1` grounded chat (`4` citations)
    8. `Engineering Mathematics` (`MA202`, `sigma`, `is_archived=True`, linked → `CS306`) — `1` PDF + `1` grounded chat (`2` citations)

---

## 5. Verification Matrix & Baselines (Updated 2026-12-20)

- **Full Backend Test Suite (`pytest backend -q`):** **`53 passed`** (`26.70s`, `unit`, `integration`, `security`, live DB/CORS/auth/cascade, audio/video/media, `Rules.md §4.3` isolation/citation/refusal gates).
- **Frontend Static Check, Tests & Build:** `tsc --noEmit` **`0` errors**; Vitest **`32 passed`** across `6` files (`ragLogic.test.ts` `8`, `client.test.ts` `8`, `chatGuardrails.test.tsx` `3`, `useAudioPlayer.test.ts` `4`, `mediaControls.test.tsx` `5`, `webQuality.test.tsx` `4`); `vite build` clean.
- **Contract Audit (`scripts/contract_audit.py`):** **`PASS`** (`23` OpenAPI paths, **`28/28`** routes matched, **`0`** deferred Phase-5 routes).
- **POC-7 (`docs/poc/poc7_voice_report.md`):** Chrome (live interactive) **PASS**; Microsoft Edge `Edg/159.0.0.0` (headless CDP) **`8/8` transitions PASS**; Firefox **UNTESTED** (not installed); Piper Audio Overview WAV `808,212` bytes, `22,050 Hz`, `18s`, `8.2s` synthesis, `?access_token=` `200`, isolation `403/404`.
- **POC-8 (`docs/poc/poc8_explainer_report.md`):** `CS302` (`90.65s` `ffprobe` / `81s` API est, `1,676,148` bytes, `h264 1280×720 + aac`, `5` slides + attribution, `6` refs, `Range 206`) & `CS306` (`86.25s` `ffprobe` / `77s` API est, `1,528,986` bytes, `h264 1280×720 + aac`, `5` slides + attribution, `5` refs, `Range 206`). Free-tier RPD: `3 → 7 / 1500`.
- **Lighthouse Desktop Audits (isolated context, zero extensions):** AuthPage `0` console errors / `0` `401`/`404` (`<main>` PASS); Home Page Accessibility **`100/100`**, Best Practices **`100/100`**; Split PDF Workspace Accessibility **`100/100`**, Best Practices **`100/100`** (with active `1.0x` Audio Overview button visible, post-`4860361`).
- **POC Suite Regressions (`scripts/run_poc_suite.py --phase 2`):** `64/64` chunks (`100.0%`) metadata intact; `0` cross-workspace leaks; `0` residual vectors after delete.
- **W6-Exit MVP Demo (`docs/poc/phase4_mvp_demo.md`):** **`9 / 9 PASS`**.
- **Performance Baselines (`docs/poc/phase4_baseline.md` & `docs/poc/phase5_baseline.md`):**
  - CPU Embeddings Throughput (`all-MiniLM-L6-v2`, 384-d, batch `32`): `42` chunks in `3,151.94 ms` (**`13.33 chunks/sec`**, `75.05 ms/chunk`).
  - Upload → Ready Indexing Latency: `8,231.4 ms` (`6p`, `5.32 KB`) to `12,939.2 ms` (`15p`, `1.05 MB`, `42` chunks — within `<= 30s` PRD target).

---

## 6. Contradictions, Discrepancies & Known Open Items

1. **Cache-hit latency (`2.54s`) & cache-miss (`5.43s` vs. `<= 5s` `[ASSUMPTION]`):** `RagService` instantiates `VectorService` (`chromadb.PersistentClient`) per HTTP request before reading PostgreSQL `query_cache_key`. Caching a process-wide `VectorService`/`EmbeddingService` singleton in Phase 5 will drop cache hits to `< 100 ms` and trim ~1–2s off cache-miss `/query`.
2. **Gemini model pin change (`OQ#2`):** Original specs specified `gemini-2.5-flash` / `2.5-flash-lite`, which returned HTTP `404` for newly provisioned keys. Runtime & specs are synced to `gemini-3.5-flash-lite` (fallback `gemini-3.1-flash-lite`). (`historical 404` explanation notes remain only in `CampusDocs_Verification_Report.md §9` & `poc4_poc6_report.md`.)
3. **Mock data vs. live rules:** `Downloads\campusdocs\src\api\mockData.ts` hardcodes static `doc_count` (`17/50/33`) and curated sample messages; live FastAPI dynamically computes actual indexed `doc_count` per workspace ID, and seeded chats come from real Gemini calls via `seed_demo_workspaces.py`.
4. **Frozen UI edge behaviors (left unedited per frozen-frontend rule):**
   - `DocumentsManagerPage`: checkbox toggle handler lacks `try/catch` if a 60m JWT expires mid-session (emits one unhandled promise rejection until reload redirects cleanly to `AuthPage`).
   - `SettingsModal`: displays `RPM`, `RPD`, and `Cache Hit Rate` without a separate `TPM` row (`tpm_used`/`tpm_limit` are present in `/usage/quota` JSON), and shows initial fallback text (`gemini-2.5-flash` / `34%`) briefly before `/usage/quota` resolves.
   - `ConversationSidebar`: supports create/search/delete + backend auto-rename on first query (`chat.py`), with no manual rename button; `ragLogic.ts` can parse numeric bracket arrays like `[3, 3, 2]` into inline bracket chips; `UploadDropzone` displays literal markdown backticks around `` `.pdf` ``.
   - `NotebookStudioSection`: workspace "Audio Overview" card runs client-side script synthesis, whereas per-message Audio Overview and `StudioDrawer` Explainer Video use `apiClient` (now cleanly displaying `"will be available in Phase 5."` toasts with zero `404`s).
   - `client.ts:setSimulate429`: affects `mockAdapter` only (covered in live-equivalent unit tests via `chatGuardrails.test.tsx`).
5. **External untracked workspace directory:** `docs/brand-film/` remains untracked on disk outside this project scope and was intentionally never modified or staged.

---

## 7. Quick Verification & Run Commands (Current State)

```powershell
# Backend tests (expect 42 passed)
.\backend\.venv\Scripts\python.exe -m pytest -v

# Frontend lint + tests (expect 0 errors, 15 passed)
cd frontend; npm run lint; npm run test; cd ..

# Contract audit (requires uvicorn running on :8000)
.\backend\.venv\Scripts\python.exe scripts/contract_audit.py

# Live servers (VITE_USE_MOCK_API="false" set in gitignored frontend/.env.local)
# Terminal 1: cd backend; .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
# Terminal 2: cd frontend; npm run dev -- --port 3000
```

**Next Phase Prerequisites (Before Starting Phase 5):**
1. Install/verify `piper` CLI & voice `.onnx` model path in `.env` (`ffmpeg` is already confirmed `available` by `/api/v1/health`).
2. Confirm Gemini free-tier daily quota headroom for structured storyboard generation.
3. Optional cleanup: delete or archive `C:\Users\User\Downloads\campusdocs\` (`Manual Step M5`).
