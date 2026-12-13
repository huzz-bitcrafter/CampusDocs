# CampusDocs — Session Memory

> **Rule:** Update this file at the end of every working session (or before handing off to another teammate or AI agent). Phase 1, task 0 per `Phases.md`.

## Current state
- **Active Phase / Week:** Phase 2 (`W2–W3`) & Phase 3 (`W4–W5`) **COMPLETE** on `2026-12-13` (approx. 3 weeks ahead of `Phases.md` W5 exit gate `2027-01-03`). Entering **Phase 4 — Frontend–Backend Integration & Core MVP (`W5–W6: 28 Dec 2026 – 10 Jan 2027`)**.
- **Repository Status:** Published private GitHub repository [`https://github.com/huzz-bitcrafter/CampusDocs`](https://github.com/huzz-bitcrafter/CampusDocs) (`PRIVATE`). `main` includes PRs #1–#18 (`a1a8a59`) plus the Phase 3 hardening pass (`fix/phase3-chat-ordering-llm-session`).
- **Demo Readiness:**
  - **Backend:** `39/39` `pytest -v` passing (`unit` + `integration` + `security`), Alembic schema at head (`cece6c217eb6`, 3 migrations across all `8` PostgreSQL tables), live `/api/v1/health` passing (`db: connected`, `chroma: connected`, `gemini_configured: true`), formal `POC-3`/`POC-5` (`docs/poc/poc3_poc5_report.md`), live `POC-4`/`POC-6` (`docs/poc/poc4_poc6_report.md`), and live HTTP `/query` -> Postgres -> `gemini-3.5-flash-lite` (incl. `>= 0.28` adversarial OOS refusal) verified.
  - **Frontend:** `48` files under `frontend/src/`, `npm run lint` (`tsc --noEmit`) `0` errors, `npm run test` (`7/7` Vitest `ragLogic.test.ts`) passing, `0` client-side secrets.
- **Known Blockers:** Pending user-only steps: (1) Confirm deletion of original `C:\Users\User\Downloads\campusdocs\` folder (Manual Step M5), (2) Optional additional real academic PDFs in `tests/fixtures/pdf/` for Phase 6 20-answer citation audit.

## Phase 1–3 Completed Tasks Ledger

| Task / PR | Branch | Feature Commit (Merge SHA) | Tests Added / Suite Total | Key Deliverables & POC Numbers |
| :--- | :--- | :--- | :--- | :--- |
| Repo Baseline & Docs (`PR #1`) | `docs/repo-publication` | `b4def7a` (`e3111cb`) | — | Root `README.md`, `docs/operations/*`, `Rules.md §5.1` solo-mode + `ae72dac` baseline |
| Session Memory (`PR #2`) | `docs/memory-update` | `2853b16` (`6d9abad`) | — | Recorded GitHub publication and branch protection configuration |
| W1 Backend Scaffold (`PR #3`) | `phase2/backend-scaffold` | `984a72a`, `6f71d05`, `516fe6c` (`b5be71c`) | `+12` (`12/12` pytest) | `POC-1..3` (`59` / `88` chunks, `2/3` multi-doc hits), early `POC-5` (`0` leaks), FastAPI scaffold |
| Step 0 Env Bring-up (`PR #4`) | `phase2/env-bringup` | `003f90b` (`dfe5e22`) | `+1` (`13/13` pytest) | Alembic init + migration `1a02dde1e998` (`8` tables), live `/api/v1/health` verified (`test_health_live.py`) |
| T1 Upload Validation (`PR #5`) | `phase2/upload-validation` | `1166e3f` (`9548276`) | `+2` (`15/15` pytest) | `.pdf` / `application/pdf` / `%PDF-` / `<=25 MB` / `0`-byte `PDF_EMPTY`, `<50` doc limit, `202` response |
| T2 Ingestion Pipeline (`PR #6`) | `phase2/ingestion-pipeline` | `7636499` (`80bb7ba`) | `+7` (`22/22` pytest) | `ChunkingService` (`900`/`120`), `EmbeddingService` (`all-MiniLM-L6-v2` 384-d), `BackgroundTasks`, negative PDF fixtures |
| T3 Document Actions (`PR #7`) | `phase2/document-actions` | `ad8033f` (`7a1a033`) | `+1` (`23/23` pytest) | `is_selected` gating, `?access_token=` PDF streaming, rich `DocumentPageContent`, `0` residual vectors on `DELETE` |
| T4 Workspace Custom (`PR #8`) | `phase2/workspace-customization` | `e095ed5` (`3ba9205`) | `+1` (`24/24` pytest) | Migration `e8b21f9d3f06` (6 workspace fields), cover image magic-byte check, `doc_count`/`max_docs`, 403 isolation |
| T5 Formal POC-3/5 (`PR #9`) | `phase2/poc-formal-runs` | `c4db709` (`14acfc1`) | `24/24` pytest | `scripts/run_poc_suite.py --phase 2`, `POC-3` (`2/3` Set A, `2/2` Set B, `64/64` chunks 100% metadata), `POC-5` (`0` leaks, `0` residual vectors) |
| T6 Retrieval Scoping (`PR #10`) | `phase3/retrieval-scoping` | `2a72d1f` (`0f7689f`) | `+3` (`27/27` pytest) | `VectorService.query_workspace` active-source gate (`ready`/`low_quality_warning` + `is_selected`), AST bypass guard |
| T7 Gemini Client (`PR #11`) | `phase3/gemini-client` | `03d31b5` (`c1babe6`) | `+4` (`31/31` pytest) | `GeminiClient`, `SlidingWindowRateLimiter`, 3-retry backoff, `query_cache_key` + migration `cece6c217eb6`, `api_usage_logs` |
| T8 RAG + Validator (`PR #12`) | `phase3/rag-citation-validator` | `4ed5f6a` (`6031f1e`) | `+3` (`34/34` pytest) | `RagService` + `CitationValidator`, `[n]` mapping & marker strip, `selected_context` actions, `t8_rag_citation_audit.md` |
| T9 Chat Query API (`PR #13`) | `phase3/conversations-query` | `d499ab4` (`f8c6e05`) | `+1` (`35/35` pytest) | `GET/POST/DELETE /conversations`, `GET /messages`, `POST /query` nested `{user_message, assistant_message, cached}` |
| T10 Usage Quota (`PR #14`) | `phase3/usage-quota` | `9083941` (`36b3041`) | `+1` (`36/36` pytest) | `GET /api/v1/usage/quota` wired to `api_usage_logs`, limiter snapshot, real `cache_hit_rate` |
| T11 Vitest Migration (`PR #15`) | `test/vitest-raglogic` | `ca76380` (`8598f2c`) | `7/7` Vitest (`0` lint err) | Migrated `frontend/src/utils/ragLogic.test.ts` to Vitest (`tsc --noEmit` clean) |
| Spec Contract Sync (`PR #16`) | `docs/contract-sync` | `e1245b7` (`f31e4e2`) | — | Reconciled `Architecture.md` with frozen frontend API contract & C5/C9/C10 decisions |
| T12 Live POC-4/6 (`PR #17`) | `phase3/poc4-poc6-live` | `ebf5383`, `67a6978` (`f1173a8`) | `36/36` pytest | Re-pinned `gemini-3.5-flash-lite`/`3.1-flash-lite`; calibrated `MIN_SIMILARITY_THRESHOLD=0.28`; `3/3` grounded (`7/7` citations, `0` fabricated), `4/4` (`100%`) OOS refusal (`docs/poc/poc4_poc6_report.md`) |
| Step 4 Memory (`PR #18`) | `docs/memory-phase2-3` | `8878528` (`a1a8a59`) | `36/36` pytest, `7/7` Vitest | Recorded Phase 1–3 ledger, schedule status, observed gotchas, and Phase 4 handoff |
| Phase 3 Hardening (`PR #19`) | `fix/phase3-chat-ordering-llm-session` | *(this PR)* | `+3` (`39/39` pytest) | Fixed Windows `created_at` tie on `user`/`assistant` messages, cached SQLAlchemy `Engine` pool in `session.py`, added `502` guard on empty Gemini `response.text`, tested `enable_fallback=True` + live HTTP `>=0.28` adversarial OOS refusal |

## Completed
- [x] Planning document set produced from Guide + Report + mockups + `[REA-1]`–`[REA-3]` (`PRD.md`, `Architecture.md`, `Design.md`, `Phases.md`, `Rules.md`)
- [x] Frontend SPA baseline built & verified (`frontend/src/`, zero secrets, zero `dangerouslySetInnerHTML`/`eval`, `7/7` Vitest, `0` TypeScript errors)
- [x] Phase 1 Walking Skeleton (`POC-1..3` + early `POC-5`) & repo publication (`PR #1`–`#3`)
- [x] Phase 2 (`W2–W3`) Backend Foundation, Auth, Workspaces, PDF Ingestion, Actions, & Formal `POC-3`/`POC-5` (`PR #4`–`#9`)
- [x] Phase 3 (`W4–W5`) Scoped Retrieval, Rate-Limited Cached Gemini Client, `CitationValidator`, Chat Query API, Usage Quota, & Live `POC-4`/`POC-6` (`PR #10`–`#17`)

## In progress
- [ ] Phase 4 (`W5–W6`): Frontend <-> Backend live integration verification (`VITE_USE_MOCK_API=false`).

## Key decisions with dates
- **2026-12-01:** Strictly Gemini API (free tier) as sole LLM provider (`Rules.md` §1.2).
- **2026-12-11:** Chunking target `900` chars / `120` overlap (`600`/`100` as tuned alternative) — `Phases.md` W4.
- **2026-12-11:** Embeddings `all-MiniLM-L6-v2` (384-d, local, approved).
- **2026-12-11:** **OQ#2 RESOLVED (superseded at runtime 2026-12-13):** Original `gemini-2.5-flash` / `gemini-2.5-flash-lite` pins were updated to env-configurable defaults.
- **2026-12-11:** **OQ#3 RESOLVED:** server TTS for `POC-8` narration = `piper` (offline, keyless, CPU; per-slide 22.05 kHz WAVs -> FFmpeg AAC/MP4), `TTS_PROVIDER=piper|edge`; `pyttsx3`/`gTTS` rejected; browser `SpeechSynthesis` stays the `POC-7`/live playback path.
- **2026-12-11:** **OQ#4 RESOLVED:** JWT Bearer HS256 — `PyJWT` + `passlib[bcrypt]`; `POST /auth/register|login` -> `{user, access_token, refresh_token}`; access 60 min, refresh 7 d with rotation; `Authorization: Bearer <token>` matches frozen `frontend/src/api/client.ts`.
- **2026-12-12:** Palette synced to exact shipped `frontend/src/index.css`: Dark `#0E0E10` obsidian canvas / `#1E1F20` islands / `#282A2C` tiles / `#141416` rail / `#2563EB` cobalt + `#8AB4F8` sky; Light `#F0F3F9` canvas / `#FFFFFF` islands+rail / `#1B57D0` cobalt.
- **2026-12-12:** Frontend API contract synced against `frontend/src/api/client.ts`: `POST /query` returns `{user_message, assistant_message, cached}`; `POST /explainer-videos` takes `{topic, message_id?}`; `GET /workspaces/{wid}/media` returns `MediaArtifact[]` (with `?asset=cover` streaming cover image).
- **2026-12-13:** **Contradiction C10 / C5 / C9 resolved:** Branch `phase2/backend-scaffold` maps to W1 scaffolding work (kept without rename, merged via PR #3 `b5be71c`); Phase 5 slide rendering uses `Pillow` strictly (`Rules.md §1.1`, not Playwright); ephemeral hosts require a persistent volume for `data/` (deferred to Phase 6). Streaming endpoints accept `?access_token=<jwt>` alongside `Authorization: Bearer <jwt>`.
- **2026-12-13:** **OQ#2 Runtime Re-Pin & Threshold Calibration (T12):** Live Google Gemini API returned `404 NOT_FOUND` on `gemini-2.5-flash` and `gemini-2.5-flash-lite` (`no longer available to new users. Please update your code to use models/gemini-3.5-flash-lite`). Re-pinned `GEMINI_MODEL=gemini-3.5-flash-lite` and `GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite` (`backend/app/core/config.py`, `llm_service.py`, `.env.example`, `scripts/extract_pdf.py`, local `.env`). Calibrated `MIN_SIMILARITY_THRESHOLD=0.28` (`in-scope: 0.5262–0.6209` vs `out-of-scope: 0.1227–0.1957`, margin gap `0.3305`).

## Next up
1. **Phase 4 (`W5–W6`) UI <-> Backend Integration against `VITE_USE_MOCK_API=false`:** Boot FastAPI (`uvicorn app.main:app --port 8000`) + Vite (`npm run dev` with `VITE_USE_MOCK_API=false` & `VITE_API_BASE_URL=http://localhost:8000/api/v1`) and verify the full `Phases.md` W6 MVP Live Demo Checkpoint (register/login -> two workspaces -> upload/reject PDFs -> toggle sources -> multi-doc Q&A -> click inline `[1]` citation jump -> PDF text-selection `Explain`/`Summarise`/`Key Points` -> out-of-scope refusal -> delete document cleanup).
2. Confirm deletion of `C:\Users\User\Downloads\campusdocs\` (Manual Step M5) and optionally add real academic PDFs into `tests/fixtures/pdf/`.
3. **Hard Gate:** Do not begin Phase 5 (voice / audio overviews / `Pillow` + `ffmpeg` explainer video) until the Phase 4 live MVP checkpoint passes cleanly.

## Gotchas
- **Windows paths & shells:** Repo path contains spaces (`3skills Projects\3skill Project 1`) — ALWAYS quote paths in PowerShell 5.1; avoid `&&`/`||` chaining.
- **Nested Git safety:** Parent directory `3skill Project 1` has its own `.git` (`CampusDocs` has 0 tracked files there); keep CampusDocs's own `.git` strictly inside `CampusDocs/`.
- **GitHub CLI & TLS behind local proxy:** `gh.exe` lives at `C:\Program Files\GitHub CLI\gh.exe`. Git for Windows uses `schannel` by default (`SEC_E_UNTRUSTED_ROOT`); pass `-c http.sslBackend=openssl` so Git honors `GIT_SSL_CAINFO`.
- **PyMuPDF quirks:** `pymupdf==2.2` emits a `FutureWarning` when importing `fitz` — always `import pymupdf`. Detect & surface `PDF_ENCRYPTED`, `PDF_EMPTY` (0 pages or 0 chars/images), and `PDF_SCANNED_NO_TEXT` (image-only / `<30` avg chars with images) verbatim; strip repeated first/last header/footer lines (>=50% page frequency on >=3 pages), control chars (`\x00`), and hyphenated line wraps.
- **ChromaDB filter syntax:** Always use `where={"$and": [{"workspace_id": str(wid)}, {"document_id": {"$in": active_ids}}]}` via `VectorService.query_workspace(...)` — direct `collection.query()` from API routes is forbidden (`test_retrieval_scoping.py` AST guard). Store collections with `hnsw:space: cosine` so similarity = `max(0.0, min(1.0, 1.0 - dist))`.
- **Gemini free-tier & model quirks observed live:**
  - Newly issued API keys return `404 NOT_FOUND` on `gemini-2.5-flash` and `gemini-2.5-flash-lite`; `gemini-3.5-flash-lite` (primary) and `gemini-3.1-flash-lite` (fallback) succeeded cleanly (`3/3` queries at `1030–1920 ms`, `1132–1333` prompt / `64–431` completion tokens).
  - `gemini-3.5-flash` runs with thinking enabled by default (`thinking: True`) and can return `text=None` under tight `max_output_tokens` budgets; `GoogleGenAITransport` raises `502 GEMINI_UPSTREAM_ERROR` on empty `response.text` so upstream truncation never masquerades as `INSUFFICIENT_EVIDENCE`.
  - Always route calls through `GeminiClient` (15 RPM / 250k TPM sliding window, 3-retry backoff honoring `Retry-After`, 5000-char / 4-turn prompt cap, `query_cache_key` DB cache); similarity pre-check `< 0.28` bypassed Gemini on `4/4` OOS queries.
- **Windows message timestamp ties & DB pooling:** `datetime.now(timezone.utc)` on Windows routinely returns identical microseconds across consecutive statements (`chat.py` enforces `now_asst >= now_user + 1us` + `Message.role` tiebreakers), and `session.py:_get_cached_engine` caches pooled SQLAlchemy engines per URL to avoid leaking connection pools per HTTP request.
- **Pytest config isolation:** `backend/tests/conftest.py` MUST pass `_env_file=None` to `Settings(...)` so developer `.env` overrides never leak into unit/integration assertions.
- **`HF_HUB_DISABLE_XET=1`:** `huggingface-hub` `hf-xet` CAS endpoint can time out on initial `all-MiniLM-L6-v2` download; disabling XET forces reliable HTTPS download.
- **Protected media URLs in Phase 4:** `WorkspaceHeroBanner.tsx` renders `<img src={workspace.cover_image_url!} />` — ensure Phase 4 live wiring passes `?access_token=<jwt>` or authenticated Blob URLs when rendering protected cover/PDF streams.
- **FFmpeg on Windows:** Invoke `subprocess.run(["ffmpeg", "-y", ...], shell=False, check=True, timeout=120)` using backend-controlled UUID paths only.

## How to run the app
```powershell
# Backend (live API)
cd backend
.\.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000

# Backend tests (from backend/)
.\.venv\Scripts\python.exe -m pytest -v

# Formal POC suites (from repo root)
.\backend\.venv\Scripts\python.exe scripts\run_poc_suite.py --phase 2 --out docs\poc\poc3_poc5_run_output.json
.\backend\.venv\Scripts\python.exe scripts\run_poc_suite.py --phase 3 --out docs\poc\poc4_poc6_run_output.json

# Frontend
cd frontend
npm install
npm run lint
npm run test
npm run dev
```
