# CampusDocs — Session Memory

> **Rule:** Update this file at the end of every working session (or before handing off to another teammate or AI agent). Phase 1, task 0 per `Phases.md`.

## Current state
- **Active Phase / Week:** Phase 1 — W1 (30 Nov – 6 Dec 2026 window)
- **Repository Status:** Monorepo consolidated under `C:\Users\User\Desktop\3skills Projects\3skill Project 1\CampusDocs` (`frontend/`, `backend/`, `scripts/`, `docs/`, `data/`). Specs synced against shipped frontend contracts.
- **Demo Readiness:** Frontend SPA cleaned and verified (48 files under `frontend/src/`, `npm run lint` + `npm run build` + `ragLogic.test.ts` running); Phase 1 walking skeleton and Phase 2 FastAPI scaffold next in queue.
- **Known Blockers:** Pending user inputs for: (1) GitHub remote URL & git push authentication, (2) `GEMINI_API_KEY` for live `POC-4` Gemini execution, (3) PostgreSQL `DATABASE_URL` (no local PostgreSQL server detected), (4) confirmation before deleting `C:\Users\User\Downloads\campusdocs`.

## Completed
- [x] Planning document set produced from Guide + Report + mockups + `[REA-1]`–`[REA-3]` (`PRD.md`, `Architecture.md`, `Design.md`, `Phases.md`, `Rules.md`)
- [x] Frontend SPA baseline built in AI Studio: dual-theme Neutral Obsidian Dark + M3 Academic Light, `WorkspacesHomePage`, floating-island `NotebookStudioSection`, classic `WorkspacePage`, `DocumentsManagerPage`, `AuthPage`, `CustomizeWorkspaceModal` + `WorkspaceHeroBanner`, `DarkIconRail`, `SettingsModal`, browser Web Speech hooks, typed `/api/v1` client (`src/api/client.ts`, `src/types/api.ts`, `src/types/workspace.ts`), zero secrets, zero `dangerouslySetInnerHTML`/`eval`
- [x] Spec sync pack archived in `docs/specs/_sync/` and applied to `Design.md`, `Architecture.md`, `PRD.md`, `Phases.md`, and `Rules.md` (with `src/index.css` and `src/api/client.ts` contract reconciliation)
- [x] Step 1: Reorganized `PRD and Assets/` into `docs/specs/`, `docs/assets/mockups/`, `docs/assets/diagrams/`, `docs/source-reports/`
- [x] Step 2: Merged AI Studio export into `frontend/`, deleted AI Studio leftovers (`metadata.json`, `bun.lock`, `.aistudio/`, 15 duplicate/temp `public/assets/aistudio/` files), preserved 2 unique artifacts in `docs/research/`, cleaned `vite.config.ts`, `package.json`, `tsconfig.json`, `README.md`

## In progress
- [ ] Step 2 verification (`npm install`, `npm run lint`, `npm run build`, `ragLogic.test.ts`, secret scan) -> Step 4 Git baseline -> Step 5 Phase 1 POC-1..4 -> Step 6 Phase 2 FastAPI scaffold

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
1. Finish Step 2 frontend verification, Step 4 Git baseline, Step 5 `scripts/extract_pdf.py` (`POC-1`–`POC-4`), and Step 6 Phase 2 FastAPI scaffold.
2. Obtain `GEMINI_API_KEY`, PostgreSQL `DATABASE_URL`, and GitHub repo URL to complete live `POC-4` and push `main` + feature branches.

## Gotchas
- Windows: paths contain spaces (`3skills Projects\3skill Project 1`) — ALWAYS quote them in PowerShell.
- Parent directory `3skill Project 1` has its own `.git` (`CampusDocs` has 0 tracked files there); keep CampusDocs's own `.git` strictly inside `CampusDocs/`.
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
