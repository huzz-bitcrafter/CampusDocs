# CampusDocs — Session Memory

> **Rule:** Update this file at the end of every working session (or before handing off to another teammate or AI agent). Phase 1, task 0 per `Phases.md`.

## Current state
- **Active Phase / Week:** Phase 2 (`W2–W3`), Phase 3 (`W4–W5`), Phase 4 (`W5–W6`), and **Phase 5 (`W7–W8`) + Final Quality & Audio Stabilization COMPLETE** on `2026-12-20` (~5 weeks ahead of `Phases.md` W8 exit gate `2027-01-24`). Ready for **Phase 6 — Hardening, Final Benchmark & Presentation**.
- **Repository Status:** Published private GitHub repository [`https://github.com/huzz-bitcrafter/CampusDocs`](https://github.com/huzz-bitcrafter/CampusDocs) (`PRIVATE`). `main` includes PRs #1–#37 (`0a4205e`) plus Phase 5 close-out & default demo seed (`PR #38`).
- **Demo Readiness:**
  - **Backend:** `53/53` `pytest backend -q` passing (`26.70s`), Alembic schema at head (`cece6c217eb6`, `8` PostgreSQL tables), live `/api/v1/health` passing (`db: connected`, `chroma: connected`, `ffmpeg: available`, `piper: available`, `gemini_configured: true`, `mode: live`), `scripts/contract_audit.py` **`28/28` PASS** (`phase5_deferred: 0`).
  - **Frontend & Audio Stabilization (`VITE_USE_MOCK_API="false"`):** `tsc --noEmit` `0` errors, Vitest **`32/32`** (`6` test files), `vite build` clean; AuthPage `0` console errors / `0` HTTP `401`/`404`; Home Page Lighthouse Desktop Accessibility **`100/100`** / Best Practices **`100/100`**; Split PDF Workspace Accessibility **`100/100`** / Best Practices **`100/100`** (with active `1.0x` Audio Overview button visible, post-`4860361`); Chrome & Microsoft Edge (`Edg/159.0.0.0`) Audio Overview transitions **`PASS`** (`8/8` in Edge); `StudioDrawer` crash resolved; `POC-7` / `POC-8` (`CS302` `90.65s` MP4 & `CS306` `86.25s` MP4) recorded under `docs/poc/`.
  - **Default Demo / Remote-Debug Seed Account:** `scripts/seed_demo_workspaces.py` defaults to `qa.audit+chrome@campusdocs.local` / `TestPass123!` (preloads all `13` workspaces — `4` Featured + `9` Recent — academic PDFs, Chroma vectors, and grounded chats). Note: original local `TA` account (`t2_auth_941723@campus.edu`, `13` workspaces, `35` docs, `19` chats) remains preserved untouched in PostgreSQL/Chroma.
- **Known Limitations:** Firefox is not installed on host (marked `UNTESTED` in `docs/poc/poc7_voice_report.md`). Optional: remove `C:\Users\User\Downloads\campusdocs\` after parity review (Manual Step M5).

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
| Phase 3 Hardening (`PR #19`) | `fix/phase3-chat-ordering-llm-session` | `7e4d594` | `+3` (`39/39` pytest) | Fixed Windows `created_at` tie on `user`/`assistant` messages, cached SQLAlchemy `Engine` pool in `session.py`, added `502` guard on empty Gemini `response.text`, tested `enable_fallback=True` + live HTTP `>=0.28` adversarial OOS refusal |

## Phase 4 Completed Tasks Ledger

| Task / PR | Branch | Merge SHA | Tests Added / Suite Total | Key Deliverables & Verification Numbers |
| :--- | :--- | :--- | :--- | :--- |
| T0 Contract Audit & Docs Sync (`PR #20`) | `phase4/contract-audit` | `aec6c12` | `39` pytest, `+4` (`11/11` Vitest) | `scripts/contract_audit.py` (`24/24` matched, `19` OpenAPI paths), `?access_token=` + cover URL glue in `client.ts`, starter workspace bootstrap, OQ#2 `gemini-3.5-flash-lite` doc sync, `README.md` & `Verification_Report.md` §9 |
| T1 Live Env & CORS (`PR #21`) | `phase4/live-env` | `a6b67d0` | `+1` (`40/40` pytest, `11/11` Vitest) | `frontend/.env.local` (`VITE_USE_MOCK_API="false"`, gitignored), `test_cors_preflight_allows_localhost_3000_and_5173`, `docs/poc/phase4_live_verification.md` |
| T2 Live Auth Flow (`PR #22`) | `phase4/auth-live` | `62a7016` | `+1` (`41/41` pytest, `11/11` Vitest) | Live Chrome register→login→`localStorage` reload→`409`/`401` errors→invalid-JWT redirect + `test_auth_live.py` |
| T3 Workspaces, Cascade & Catalog (`PR #23`) | `phase4/workspaces-live` | `1651a03` | `+1` pytest + subtests (`42/42` pytest, `11/11` Vitest) | Live Chrome 8 icons, cover upload/magic-byte spoof rejection, `custom_summary`, Featured & Archive tabs, disposable cascade `0` PG/Chroma residuals, Downloads catalog seeder (`scripts/seed_demo_workspaces.py`), RAG overview study-prompt anchoring |
| T4 Upload & Pipeline (`PR #24`) | `phase4/upload-live` | `ee7708e` | `42/42` pytest, `11/11` Vitest | Live `202` mixed batch + `UNSUPPORTED_FILE_TYPE`, timestamped `pending→extracting→indexing→ready\|low_quality_warning\|failed` (`PDF_ENCRYPTED`/`PDF_SCANNED_NO_TEXT`/`PDF_EMPTY`), `is_selected` scoping (`400 NO_ACTIVE_SOURCES`), atomic delete `0` Chroma/PG residuals |
| T5 Viewer, Citations & Quick-Bar (`PR #25`) | `phase4/viewer-citations-live` | `618fb91` | `42/42` pytest, `11/11` Vitest | `DocumentPageContent` rendering, `?access_token=` `200` PDF tab + `401` guard, cross-doc `[n]` citation jump + highlight banner, `SelectionQuickBar` `Explain` grounded reply |
| T6 Chat, Guardrails & Voice (`PR #26`) | `phase4/chat-live` | `d2de725` | `42/42` pytest, `+3` (`14/14` Vitest) | Conversation search/create/auto-rename/delete, nested `QueryResponse`, `Cached hit` badge, OOS `INSUFFICIENT_EVIDENCE` card, Voice STT/TTS UI diagnostics, `chatGuardrails.test.tsx` (`429` cooldown banner & `502` toast branches) |
| T7 Quota & Phase-5 Media Guard (`PR #27`) | `phase4/quota-media` | `5b89a19` | `42/42` pytest, `+1` (`15/15` Vitest) | Live `/usage/quota` telemetry in `SettingsModal`; guarded `generateAudioOverview`/`createExplainerVideo`/`getMediaArtifact` inside `client.ts` (`0` HTTP `404`s, `"available in Phase 5"` toasts) |
| T8 W6-Exit Demo, Baselines & Close-Out (`PR #28`) | `phase4/mvp-demo` | *(this PR)* | `42/42` pytest, `15/15` Vitest | `docs/poc/phase4_mvp_demo.md` (`9/9 PASS`), `docs/poc/phase4_baseline.md` (`Guide Table 4`), live `POC-1..6` regression + contract audit, updated `README.md` & `Memory.md` |

## Phase 5 & Stabilization Completed Tasks Ledger (`PR #29–#38`)

| Task / PR | Branch | Merge SHA | Tests Added / Suite Total | Key Deliverables & Verification Numbers |
| :--- | :--- | :--- | :--- | :--- |
| Phase 4 Handoff (`PR #29`) | `docs/phase4-implementation-handoff` | `18ae7cd` | `42` pytest, `15` Vitest | Consolidated `Implementation.md` ledger & seeded formula chats |
| T0 Perf Singletons (`PR #30`) | `phase5/perf-singleton` | `3573724` | `42+` pytest | Process-wide `VectorService`/`EmbeddingService` singletons, `docs/poc/phase5_baseline.md` |
| T1 Piper TTS Service (`PR #31`) | `phase5/tts-service` | `e46a407` | pytest green | `audio_service.py` Piper wrapper (`22.05 kHz` WAV), `PIPER_*` config, `/health` `piper` field |
| T2 Audio Overview API (`PR #32`) | `phase5/audio-overview` | `fd8340f` | pytest green | `POST /workspaces/{wid}/messages/{mid}/audio-overview`, caching, isolation |
| T3 Explainer Video Service (`PR #33`) | `phase5/explainer-service` | `2071f19` | pytest green | `video_service.py` (Pillow `1280×720` slides + Piper + FFmpeg H.264/AAC MP4) |
| T4 Media Routes (`PR #34`) | `phase5/media-routes` | `f919494` | `53` pytest | `POST /explainer-videos`, `GET /media/{aid}`, `GET /media/{aid}/download`, `contract_audit.py` **`28/28`** |
| T6 Frontend Media Wiring (`PR #35`) | `phase5/frontend-wiring` | `72a8998` | `19` Vitest | Lifted Phase-5 guard in `client.ts` + 4 micro-fixes *(note: PR #35 landed T6 before T5/T7)* |
| Audio & Studio Stabilization (`PR #36`) | `fix/audio-playback-studio-crash` | `0afaa1b` | `+9` (`28` Vitest) | `AudioPlaybackController` (`seq` guard, `35ms` post-cancel yield, sentence chunking, `lastTrack` replay, `not-allowed` short-circuit, `resume()` guard), `useVoiceInput` `90ms` drain, `StudioDrawer`/`NotebookStudioPanel` `explainer_video` filter, `ExplainerVideoCard` crash guard + `getSlideDurationMs` + `<video>` self-pause fix, `1.0x` contrast (`4860361`) |
| Web Quality & A11y (`PR #37`) | `fix/web-quality-and-ui-consistency` | `0a4205e` | `+4` (`32` Vitest) | Eliminated AuthPage `401`/`favicon` `404`, shared `splitBoldMarkdownRuns` (`ChatPanel`+`NotebookChatPanel`), `<main>`/`autoComplete`, `DarkIconRail` badge isolation + singular grammar, `ConversationSidebar`/`TopHeaderBar`/`PdfViewerPane` AA contrast, serialized single+bulk source toggles |
| Phase 5 Close-Out & Demo Seed (`PR #38`) | `docs/phase5-closeout-and-default-demo-seed` | *(this PR)* | `53` pytest, `32` Vitest | `poc7_voice_report.md`, `poc8_explainer_report.md`, `phase5_w7_w8_demo.md`, default `scripts/seed_demo_workspaces.py` account (`qa.audit+chrome@campusdocs.local` / `TestPass123!`), updated `Memory.md` & `Implementation.md` |

## Completed
- [x] Planning document set produced from Guide + Report + mockups + `[REA-1]`–`[REA-3]` (`PRD.md`, `Architecture.md`, `Design.md`, `Phases.md`, `Rules.md`)
- [x] Frontend SPA baseline built & verified (`frontend/src/`, zero secrets, zero `dangerouslySetInnerHTML`/`eval`, `32/32` Vitest, `0` TypeScript errors, `vite build` clean)
- [x] Phase 1 Walking Skeleton (`POC-1..3` + early `POC-5`) & repo publication (`PR #1`–`#3`)
- [x] Phase 2 (`W2–W3`) Backend Foundation, Auth, Workspaces, PDF Ingestion, Actions, & Formal `POC-3`/`POC-5` (`PR #4`–`#9`)
- [x] Phase 3 (`W4–W5`) Scoped Retrieval, Rate-Limited Cached Gemini Client, `CitationValidator`, Chat Query API, Usage Quota, & Live `POC-4`/`POC-6` (`PR #10`–`#17`)
- [x] Phase 4 (`W5–W6`) Frontend ↔ Backend Live Integration (`VITE_USE_MOCK_API=false`), W6-Exit MVP Demo (`9/9 PASS`), & Baselines (`PR #20`–`#28`)
- [x] Phase 5 (`W7–W8`) Voice, Piper Audio Overviews, Explainer Video Studio (`POC-7` Chrome/Edge + `POC-8` 2-workspace MP4s), & Final Quality/Audio Stabilization (`PR #29`–`#38`)

## In progress
- [ ] Phase 6 (Hardening, final `Guide Table 4` 10-suite verification, ~100-page workspace benchmark, deployment docs per `C9`, final report/presentation).

## Key decisions with dates
- **2026-12-01:** Strictly Gemini API (free tier) as sole LLM provider (`Rules.md` §1.2).
- **2026-12-11:** Chunking target `900` chars / `120` overlap (`600`/`100` as tuned alternative) — `Phases.md` W4.
- **2026-12-11:** Embeddings `all-MiniLM-L6-v2` (384-d, local, approved).
- **2026-12-11:** **OQ#2 RESOLVED:** primary `gemini-2.5-flash` (`GEMINI_MODEL`), automatic fallback `gemini-2.5-flash-lite` (`GEMINI_FALLBACK_MODEL`) on `429`/`503` after backoff and for auxiliary generation; verify live free-tier limits in AI Studio during `POC-4`.
- **2026-12-11:** **OQ#3 RESOLVED:** server TTS for `POC-8` narration = `piper` (offline, keyless, CPU; per-slide 22.05 kHz WAVs -> FFmpeg AAC/MP4), `TTS_PROVIDER=piper|edge`; `pyttsx3`/`gTTS` rejected; browser `SpeechSynthesis` stays the `POC-7`/live playback path.
- **2026-12-11:** **OQ#4 RESOLVED:** JWT Bearer HS256 — `PyJWT` + `passlib[bcrypt]`; `POST /auth/register|login` -> `{user, access_token, refresh_token}`; access 60 min, refresh 7 d with rotation; `Authorization: Bearer <token>` matches frozen `frontend/src/api/client.ts`.
- **2026-12-12:** Palette synced to exact shipped `frontend/src/index.css`: Dark `#0E0E10` obsidian canvas / `#1E1F20` islands / `#282A2C` tiles / `#141416` rail / `#2563EB` cobalt + `#8AB4F8` sky; Light `#F0F3F9` canvas / `#FFFFFF` islands+rail / `#1B57D0` cobalt.
- **2026-12-12:** Frontend API contract synced against `frontend/src/api/client.ts`: `POST /query` returns `{user_message, assistant_message, cached}`; `POST /explainer-videos` takes `{topic, message_id?}`; `GET /workspaces/{wid}/media` returns `MediaArtifact[]` (with `?asset=cover` streaming cover image).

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
1. **Phase 6 — Hardening, Final Benchmarks & Presentation:**
   - Run the 10 `Guide Table 4` test suites including the 20-answer citation audit and ~100-page workspace performance benchmark.
   - Finalize deployment docs per `C9` (persistent disk volume for `data/` on ephemeral hosts).
   - Prepare final demo deck/report (with Firefox noted as untested if still absent, and `api_duration_sec` vs `ffprobe` rounding noted).
2. **Optional Developer Cleanup:** Run `.\backend\.venv\Scripts\python.exe scripts/seed_demo_workspaces.py` on any fresh clone to preload the `13` default demo workspaces (`qa.audit+chrome@campusdocs.local` / `TestPass123!`). Optional: archive/delete `C:\Users\User\Downloads\campusdocs\` (M5).

## Gotchas
- **Windows localhost proxy & HTTP clients:** Local proxy variables in shell environments reject `http://127.0.0.1:8000` with `400 Bad Request` — backend verification scripts (`httpx.Client`) must pass `trust_env=False`.
- **Vite `.env.local` vs `.env` precedence:** `frontend/.env` keeps `VITE_USE_MOCK_API="true"` for mock preview, while gitignored `frontend/.env.local` overrides it to `VITE_USE_MOCK_API="false"` for live development (`npm run dev -- --port 3000`).
- **Workspace-overview study queries vs. `0.28` threshold:** Generic study prompts (`"List key formulas and definitions..."`, `"Summarize the highest-yield exam concepts..."`) match corpus themes rather than domain nouns (`0.11–0.27` raw cosine). `RagService` detects `_OVERVIEW_QUERY_RE` (anchoring retrieval to active doc stems) while preserving strict `0.28` precheck-bypass on all standard/OOS queries and keeping Gemini's `INSUFFICIENT_EVIDENCE` guard active.
- **Per-request `PersistentClient` cache-hit latency:** Currently `RagService` instantiates `VectorService` per request before checking PostgreSQL `query_cache_key`, causing `~2.54s` latency even on `cached: true` (`0`-token) responses.
- **Frozen UI edge behaviors observed during live QA (`frontend/src` untouched per rule):**
  - `DocumentsManagerPage` checkbox toggle lacks `try/catch` around expired-JWT `401` (rejects uncaught in console once until page reload redirects to `AuthPage`).
  - `SettingsModal` displays RPM, RPD, and Cache Hit Rate while omitting a dedicated `TPM` row returned by `/usage/quota`; pre-fetch initial defaults show `gemini-2.5-flash` / `34%` briefly until `/usage/quota` resolves.
  - `ConversationSidebar` supports create/search/delete + backend auto-rename on first query (`chat.py`), with no manual rename button; numeric vectors like `[3, 3, 2]` can render as citation chips in `ragLogic.ts`.
  - `NotebookStudioSection` "Audio Overview" card uses local scripted TTS synthesis, whereas per-message Audio Overview & `StudioDrawer` Explainer Video use `apiClient`.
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
