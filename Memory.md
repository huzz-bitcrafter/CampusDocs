# CampusDocs — Session Memory

> **Rule:** Update this file at the end of every working session (or before handing off to another teammate or AI agent). Phase 1, task 0 per `Phases.md`.

## Current state
- **Active Phase / Week:** Phase 2 — W2–W3 (Backend build in progress)
- **Repository Status:** Published private GitHub repository [`https://github.com/huzz-bitcrafter/CampusDocs`](https://github.com/huzz-bitcrafter/CampusDocs) (`PRIVATE`). `main` includes PR #1 (`e3111cb`), PR #2 (`6d9abad`), and PR #3 (`b5be71c`, merging `phase2/backend-scaffold` = W1 scaffolding work, branch preserved without rename).
- **Demo Readiness:** Frontend SPA cleaned and verified (48 files under `frontend/src/`, `tsc --noEmit` 0 errors, `vite build` clean, `7/7` `ragLogic.test.ts` passing, `0` secrets); Alembic initial schema applied to live PostgreSQL (`8` tables), live `/api/v1/health` verified (`db: connected`, `chroma: connected`, `ffmpeg: available`, `gemini_configured: true`), `13/13` `pytest` passing.
- **Known Blockers:** Pending user-only steps: (1) Confirm deletion of original `C:\Users\User\Downloads\campusdocs\` folder (Manual Step M5), (2) Optional additional real academic PDFs in `tests/fixtures/pdf/`.

## Completed
- [x] Planning document set produced from Guide + Report + mockups + `[REA-1]`–`[REA-3]` (`PRD.md`, `Architecture.md`, `Design.md`, `Phases.md`, `Rules.md`)
- [x] Frontend SPA baseline built in AI Studio: dual-theme Neutral Obsidian Dark + M3 Academic Light, `WorkspacesHomePage`, floating-island `NotebookStudioSection`, classic `WorkspacePage`, `DocumentsManagerPage`, `AuthPage`, `CustomizeWorkspaceModal` + `WorkspaceHeroBanner`, `DarkIconRail`, `SettingsModal`, browser Web Speech hooks, typed `/api/v1` client (`src/api/client.ts`, `src/types/api.ts`, `src/types/workspace.ts`), zero secrets, zero `dangerouslySetInnerHTML`/`eval`
- [x] Spec sync pack archived in `docs/specs/_sync/` and applied to `Design.md`, `Architecture.md`, `PRD.md`, `Phases.md`, and `Rules.md` (with `src/index.css` and `src/api/client.ts` contract reconciliation)
- [x] Step 1: Reorganized `PRD and Assets/` into `docs/specs/`, `docs/assets/mockups/`, `docs/assets/diagrams/`, `docs/source-reports/`
- [x] Step 2: Merged AI Studio export into `frontend/`, deleted AI Studio leftovers (`metadata.json`, `bun.lock`, `.aistudio/`, 15 duplicate/temp `public/assets/aistudio/` files), preserved 2 unique artifacts in `docs/research/`, cleaned `vite.config.ts`, `package.json`, `tsconfig.json`, `README.md`
- [x] Local Kickoff Steps 4–6 (`phase1/walking-skeleton` @ `48082be`, `69df27d`; `phase2/backend-scaffold` @ `984a72a`, `6f71d05`, `516fe6c` -> PR #3 `b5be71c`): verified `POC-1..3` + `POC-5` isolation probe (`scripts/extract_pdf.py --skip-llm`), scaffolded FastAPI core/models/schemas/services/v1 routes, and verified `12/12` `pytest` passing.
- [x] Repo Publication (2026-12-13): Created private GitHub repo `https://github.com/huzz-bitcrafter/CampusDocs` (`PRIVATE`), pushed `main` (`ae72dac`), `phase1/walking-skeleton` (`69df27d`), `phase2/backend-scaffold` (`516fe6c`), and `docs/repo-publication` (`b4def7a`).
- [x] Placed publication docs & spec rules (`docs/repo-publication` `b4def7a` -> merged into `main` via PR #1 `https://github.com/huzz-bitcrafter/CampusDocs/pull/1`, merge SHA `e3111cb`): replaced root `README.md` (with `http://localhost:5173` port fix), placed `docs/operations/CampusDocs_Backend_Operations_Guide.md` and `docs/operations/CampusDocs_Verification_Report.md`, and added `Rules.md §5.1` solo-mode & `ae72dac` baseline notes (Contradictions C3 & C4).
- [x] Configured `main` solo-mode branch protection via GitHub API (`required_approving_review_count: 0`, `enforce_admins: false`, `allow_force_pushes: false`, `allow_deletions: false`).
- [x] Step 0 (`phase2/env-bringup`, PR #4 `dfe5e22`): Initialized Alembic (`backend/alembic.ini`, `backend/alembic/env.py`), generated & applied initial schema (`1a02dde1e998`, all 8 tables), verified live `uvicorn` `/api/v1/health` (`db: connected`, `gemini_configured: true`), added `test_health_live.py`, `13/13` pytest passing.
- [x] Phase 2 T1 (`phase2/upload-validation`, PR #5 `9548276`): Tightened `StorageService.validate_and_store_pdf` (`.pdf`, `application/pdf`, `%PDF-`, `<=25 MB`, `0`-byte `PDF_EMPTY`, SHA-256, server UUID path) and `POST /workspaces/{wid}/documents` (`status="pending"`, `<50` limit, `202 {uploaded, rejected}`); `15/15` pytest passing.
- [x] Phase 2 T2 (`phase2/ingestion-pipeline`, PR #6 `80bb7ba`): Implemented `ChunkingService` (900/120 + canonical metadata), `EmbeddingService` (`all-MiniLM-L6-v2` 384-d batch 32), `ingestion_service.process_document_ingestion` via FastAPI `BackgroundTasks` (`pending -> extracting -> indexing -> ready | low_quality_warning | failed`), and strict canonical metadata enforcement in `VectorService`; `22/22` pytest passing (including `POC-5` isolation + negative PDF fixtures).
- [x] Phase 2 T3 (`phase2/document-actions`, PR #7 `7a1a033`): Restricted `PATCH /documents/{did}` `is_selected` to `ready`/`low_quality_warning` docs, added `get_current_user_id_stream` supporting `Bearer` or `?access_token=` on `GET /documents/{did}/file`, derived rich `DocumentPageContent` titles/paragraphs, and verified 403/404 isolation + 0 residual ChromaDB vectors after `DELETE`; `23/23` pytest passing.
- [x] Phase 2 T4 (`phase2/workspace-customization`, PR #8 `3ba9205`): Added `icon`, `is_featured`, `is_archived`, `publisher`, `cover_variant`, `linked_workspace_id` to `Workspace` + Alembic migration `e8b21f9d3f06`, extended `PATCH /workspaces/{wid}`, validated MIME + magic bytes on `POST /cover`, enabled `?access_token=` / `?artifact_id=` on `GET /workspaces/{wid}/media`, and verified `doc_count`/`max_docs` + 403 isolation; `24/24` pytest passing.
- [x] Phase 2 T5 (`phase2/poc-formal-runs`, PR #9 `14acfc1`): Added `scripts/run_poc_suite.py` running `POC-3` (two subject sets, `2/3` & `2/2` multi-PDF top-5 hits, `64/64` chunks 100% metadata intact) and `POC-5` (unfiltered leak vs `0` scoped leaks + `0` residual vectors after delete) via production backend services; documented in `docs/poc/poc3_poc5_report.md` with REA evidence audit (`24/24` pytest passing).
- [x] Phase 3 T6 (`phase3/retrieval-scoping`, PR #10 `0f7689f`): Hardened `VectorService.query_workspace` + `get_active_document_ids` (`status IN ('ready', 'low_quality_warning') AND is_selected=True`), enforcing `WORKSPACE_FORBIDDEN` / `NO_ACTIVE_SOURCES`, AST direct-query guard, and cross-workspace ID bypass rejection; `27/27` pytest passing.
- [x] Phase 3 T7 (`phase3/gemini-client`, PR #11 `c1babe6`): Implemented `GeminiClient` + `SlidingWindowRateLimiter` in `llm_service.py` (RPM/TPM sliding window, 3-retry `1s->2s->4s` + jitter backoff honoring `Retry-After`, 5000-char/4-turn prompt cap, `messages.query_cache_key` caching + Alembic migration `cece6c217eb6`, `api_usage_logs` telemetry); stubbed-transport unit suite `31/31` pytest passing.
- [x] Phase 3 T8 (`phase3/rag-citation-validator`, PR #12 `6031f1e`): Implemented `RagService` + `CitationValidator` (`[n]` metadata mapping, fabricated-marker stripping, `MIN_SIMILARITY_THRESHOLD=0.25` refusal precheck, `selected_context` Explain/Summarise/Key Points variants) + REA evidence audit (`docs/poc/t8_rag_citation_audit.md`); `34/34` pytest passing.
- [x] Phase 3 T9 (`phase3/conversations-query`, PR #13 `f8c6e05`): Added `backend/app/schemas/chat.py`, `backend/app/api/v1/chat.py` (`GET/POST/DELETE /conversations`, `GET /messages`, `POST /query` returning nested `{user_message, assistant_message, cached}`), auto-titling, and `test_rag_pipeline.py`; `35/35` pytest passing.
- [x] Phase 3 T10 (`phase3/usage-quota`, PR #14 `36b3041`): Wired `GET /api/v1/usage/quota` to `api_usage_logs`, `SlidingWindowRateLimiter` live snapshot, and real `cache_hit_rate` computed from `messages`; `36/36` pytest passing.
- [x] Phase 3 T11 (`test/vitest-raglogic`): Migrated `frontend/src/utils/ragLogic.test.ts` from `node:test` to `vitest` (only allowed `frontend/src/` change); `npm run lint` 0 errors, `npm run test` green (`7/7` Vitest passing).

## In progress
- [ ] Phase 3 T12 (`poc4-poc6-live`) followed by spec contract sync & final `Memory.md` report.

## Key decisions with dates
- **2026-12-01:** Strictly Gemini API (free tier) as sole LLM provider (`Rules.md` §1.2).
- **2026-12-11:** Chunking target `900` chars / `120` overlap (`600`/`100` as tuned alternative) — `Phases.md` W4.
- **2026-12-11:** Embeddings `all-MiniLM-L6-v2` (384-d, local, approved).
- **2026-12-11:** **OQ#2 RESOLVED:** primary `gemini-2.5-flash` (`GEMINI_MODEL`), automatic fallback `gemini-2.5-flash-lite` (`GEMINI_FALLBACK_MODEL`) on `429`/`503` after backoff and for auxiliary generation; verify live free-tier limits in AI Studio during `POC-4`.
- **2026-12-11:** **OQ#3 RESOLVED:** server TTS for `POC-8` narration = `piper` (offline, keyless, CPU; per-slide 22.05 kHz WAVs -> FFmpeg AAC/MP4), `TTS_PROVIDER=piper|edge`; `pyttsx3`/`gTTS` rejected; browser `SpeechSynthesis` stays the `POC-7`/live playback path.
- **2026-12-11:** **OQ#4 RESOLVED:** JWT Bearer HS256 — `PyJWT` + `passlib[bcrypt]`; `POST /auth/register|login` -> `{user, access_token, refresh_token}`; access 60 min, refresh 7 d with rotation; `Authorization: Bearer <token>` matches frozen `frontend/src/api/client.ts`.
- **2026-12-12:** Palette synced to exact shipped `frontend/src/index.css`: Dark `#0E0E10` obsidian canvas / `#1E1F20` islands / `#282A2C` tiles / `#141416` rail / `#2563EB` cobalt + `#8AB4F8` sky; Light `#F0F3F9` canvas / `#FFFFFF` islands+rail / `#1B57D0` cobalt.
- **2026-12-12:** Frontend API contract synced against `frontend/src/api/client.ts`: `POST /query` returns `{user_message, assistant_message, cached}`; `POST /explainer-videos` takes `{topic, message_id?}`; `GET /workspaces/{wid}/media` returns `MediaArtifact[]` (with `?asset=cover` streaming cover image).
- **2026-12-13:** **Contradiction C10 / C5 / C9 resolved:** Branch `phase2/backend-scaffold` maps to W1 scaffolding work (kept without rename, merged via PR #3 `b5be71c`); Phase 5 slide rendering uses `Pillow` strictly (`Rules.md §1.1`, not Playwright); ephemeral hosts require a persistent volume for `data/` (deferred to Phase 6). Streaming endpoints accept `?access_token=<jwt>` alongside `Authorization: Bearer <jwt>`.

## Installed skills — usage instruction (user-directed)
1. At session start, list available skills (global `~\.gemini\antigravity` / `~\.gemini\config\skills`; project `c:\Tools.agent\skills` or `c:\Tools.agents\skills`).
2. Use the **gsd-* skills (Get Shit Done v1.42.3)** to structure each task as plan -> execute -> verify checkpoints.
3. **Ralph (`snarktank/ralph`)** only for long autonomous batch runs (e.g., the full POC suite) — never for one-off edits.
4. **Zoo Code (`Zoo-Code-Org/Zoo-Code`)** for codebase research; **REA (`rea` MCP v7.1.0)** only for explicitly requested new product research (time-boxed; never copy code/assets from the reference product).
5. **Ghidra** is unused for this web project. If a skill does not apply, proceed with built-in tools — never let skill discovery stall the task.

## Workflow rules (binding)
- **Per-feature git discipline (`Rules.md` §5.4):** every new feature = new branch (`feat/<scope>-<kebab-desc>` or matching phase/POC prefix) + incremental commits (scaffold -> implementation -> tests-green) + push/PR at session end. Never commit features directly to `main`; never end a session with a completed feature uncommitted.
- Never commit `.env`, `data/` binaries, AI Studio temp files, or fake demo datasets (`Rules.md` §6).
- After every retrieval/RAG edit, re-run the `POC-5` / `POC-4` / `POC-6` regression gates (`Rules.md` §4.3).

## Next up
1. Prompt 2 (backend build) prerequisites: populate root `.env` from `.env.example` with `GEMINI_API_KEY`, PostgreSQL `DATABASE_URL`, and `JWT_SECRET_KEY` (Manual Step M3), then run Alembic bring-up (`alembic init` / initial migration + `alembic upgrade head`).
2. Confirm deletion of `C:\Users\User\Downloads\campusdocs\` (Manual Step M5) and execute live `POC-4` Gemini verification (`scripts/extract_pdf.py`).
3. Continue Phase 2/3 backend implementation on feature branches per `Rules.md §5.4`.

## Gotchas
- Windows: paths contain spaces (`3skills Projects\3skill Project 1`) — ALWAYS quote them in PowerShell.
- Parent directory `3skill Project 1` has its own `.git` (`CampusDocs` has 0 tracked files there); keep CampusDocs's own `.git` strictly inside `CampusDocs/`.
- GitHub CLI (`gh.exe`) is installed at `C:\Program Files\GitHub CLI\gh.exe`; if a pre-existing shell's `PATH` misses it, prepend `C:\Program Files\GitHub CLI`.
- Git for Windows uses `http.sslbackend=schannel` by default, which fails with `SEC_E_UNTRUSTED_ROOT` behind the Antigravity local HTTPS proxy; pass `-c http.sslBackend=openssl` (or `GIT_CONFIG_COUNT=1` / `http.sslBackend=openssl`) so Git honors `GIT_SSL_CAINFO`.
- ChromaDB filter must always inject `workspace_id` (`where={"$and": [{"workspace_id": wid}, {"document_id": {"$in": active_ids}}]}`) — direct `collection.query()` from routes is forbidden.
- `WorkspaceHeroBanner.tsx` renders `<img src={workspace.cover_image_url!} />`: when wiring live auth in Phase 4, fetch protected cover blobs with Bearer auth or short-lived signed tokens rather than relying on unauthenticated `<img>` requests.
- Gemini free-tier: expect `429`s; always via `GeminiClient` with sliding-window limiter + bounded backoff + cache; never fabricate answers when quota is exhausted.
- PyMuPDF: encrypted -> `PDF_ENCRYPTED`; zero text on image pages -> `PDF_SCANNED_NO_TEXT`; zero pages/content -> `PDF_EMPTY` — surface these codes verbatim to the frontend.
- FFmpeg on Windows: use full path from config; invoke `subprocess.run(["ffmpeg", ...], shell=False)` only.

## How to run the app
```powershell
# Backend (Phase 1+)
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend
cd frontend
npm install
npm run dev
```
