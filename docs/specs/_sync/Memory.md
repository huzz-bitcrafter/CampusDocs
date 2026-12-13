# CampusDocs — Session Memory

> **Rule:** Update this file at the end of every working session (or before handing off to another teammate or AI agent). Phase 1, task 0 per `Phases.md`.

## Current state
- **Active Phase / Week:** Phase 1 — W1 (30 Nov – 6 Dec 2026 window; repo consolidation in progress)
- **Repository Status:** NOT yet consolidated — planning docs live in `PRD and Assets\` (Antigravity workspace root `C:\Users\User\Desktop\3skills Projects\3skill Project 1\CampusDocs`) and the completed AI Studio frontend export sits in a second workspace root `C:\Users\User\Downloads\campusdocs`. No `frontend\`, `backend\`, `scripts\`, `docs\`, or GitHub push yet.
- **Demo Readiness:** Frontend SPA built and visually verified (48 files under `src\`, 7/7 `ragLogic.test.ts` passing); backend not started.
- **Known Blockers:** None — next action is running the Antigravity Kickoff Prompt v2 (`docs\specs\_sync\Antigravity_Kickoff_Prompt_v2.md`).

## Completed
- [x] Planning document set produced from Guide + Report + mockups + [REA-1]–[REA-3] (PRD / Architecture / Design / Phases / Rules)
- [x] Frontend SPA baseline built in AI Studio: dual-theme Neutral Obsidian Dark + Academic Light, `WorkspacesHomePage`, floating-island `NotebookStudioSection`, classic `WorkspacePage`, `DocumentsManagerPage`, `AuthPage`, `CustomizeWorkspaceModal` + `WorkspaceHeroBanner`, `DarkIconRail`, `SettingsModal`, browser Web Speech hooks, typed `/api/v1` client (`src\api\client.ts`, `src\types\api.ts`, `src\types\workspace.ts`), zero secrets, zero `dangerouslySetInnerHTML`/`eval`
- [x] Spec sync pack produced (2026-12-11): Design/Architecture patches, PRD §10 OQ #2/#3/#4 resolutions, POC-1→4 dataset & verification checklist

## In progress
- [ ] Run Kickoff Prompt v2: reorganize `PRD and Assets` → `docs\`, merge AI Studio export → `frontend\`, clean AI Studio artifacts, sync specs, git init + GitHub push, Phase 1 POC-1→4, Phase 2 scaffold

## Key decisions with dates
- **2026-12-01:** Strictly Gemini API (free tier) as sole LLM provider (`Rules.md` §1.2).
- **2026-12-11:** Chunking target 900 chars / 120 overlap (600/100 as tuned alternative) — `Phases.md` W4.
- **2026-12-11:** Embeddings `all-MiniLM-L6-v2` (384-d, local, approved).
- **2026-12-11 (re-pinned 2026-12-14):** **OQ#2 RESOLVED:** primary `gemini-3.5-flash-lite` (`GEMINI_MODEL`), automatic fallback `gemini-3.1-flash-lite` (`GEMINI_FALLBACK_MODEL`) on 429/503 after backoff and for auxiliary generation *(re-pinned from legacy 2.5 Flash after live 404s)*; model IDs are env vars — verified live in POC-4/6.
- **2026-12-11:** **OQ#3 RESOLVED:** server TTS for POC-8 narration = `piper` (offline, keyless, CPU; per-slide 22.05 kHz WAVs → FFmpeg AAC/MP4), `TTS_PROVIDER=piper|edge` (edge-tts optional online quality swap); `pyttsx3`/`gTTS` rejected; browser `SpeechSynthesis` stays the POC-7/live playback path.
- **2026-12-11:** **OQ#4 RESOLVED:** JWT Bearer HS256 — `PyJWT` + `passlib[bcrypt]`; `POST /auth/register|login` → `{user, access_token, refresh_token}`; access 60 min, refresh 7 d with rotation; `Authorization: Bearer <token>` matches the frozen frontend client; cookie sessions rejected (cross-origin overhead).
- **2026-12-11:** Finalized palette locked to the shipped `src\index.css`: dark `#0E0E10` canvas / `#1E1F20` islands / `#282A2C` tiles / `#141416` rail / `#8AB4F8` sky; light `#F0F3F9` canvas / `#FFFFFF` islands+rail / `#1B57D0` cobalt.
- **2026-12-11:** Frontend API contract is the frozen baseline: query response envelope `{user_message, assistant_message, cached}`; `POST /explainer-videos` takes `message_id`; `cover_image_url` served only via authenticated `GET /workspaces/{wid}/media?asset=cover`.

## Installed skills — usage instruction (user-directed)
1. At session start, list available skills (global `~\.gemini\antigravity` / `~\.gemini\config\skills`; project `c:\Tools.agent\skills` or `c:\Tools.agents\skills`).
2. Use the **gsd-\* skills (Get Shit Done v1.42.3)** to structure each task as plan → execute → verify checkpoints.
3. **Ralph (snarktank/ralph)** only for long autonomous batch runs (e.g., the full POC suite) — never for one-off edits.
4. **Zoo Code (Zoo-Code-Org/Zoo-Code)** for codebase research; **REA (rea MCP v7.1.0)** only for explicitly requested new product research (time-boxed, Never copy code/assets from the reference product).
5. **Ghidra** is unused for this web project. If a skill does not apply, proceed with built-in tools — never let skill discovery stall the task.

## Workflow rules (binding)
- **Per-feature git discipline (`Rules.md` §5.4):** every new feature = new branch (`feat/<scope>-<kebab-desc>` or matching phase/POC prefix) + incremental commits (scaffold → implementation → tests-green) + push/PR at session end. Never commit features directly to `main`; never end a session with a completed feature uncommitted.
- Never commit `.env`, `data\` binaries, AI Studio temp files, or fake demo datasets (`Rules.md` §6).
- After every retrieval/RAG edit, re-run the POC-5 / POC-4 / POC-6 regression gates (`Rules.md` §4.3).

## Next up
1. Run the Kickoff Prompt v2 (Steps 1–7) — repo consolidation, GitHub push, Phase 1 POC-1→4, Phase 2 scaffold.
2. Then: W2 formal `POC-3` + `POC-5` under authenticated routes.

## Gotchas
- Windows: paths contain spaces (`3skills Projects\3skill Project 1`) — ALWAYS quote them in PowerShell.
- The workspace has TWO roots (Desktop CampusDocs + Downloads\campusdocs) until consolidation completes — never create duplicate specs in both.
- ChromaDB filter must always inject `workspace_id` (`where={"$and": [{"workspace_id": wid}, {"document_id": {"$in": active_ids}}]}`) — direct `collection.query()` from routes is forbidden.
- Gemini free-tier: expect `429`s; always via `GeminiClient` with sliding-window limiter + bounded backoff + cache; never fabricate answers when quota is exhausted.
- PyMuPDF: encrypted → `PDF_ENCRYPTED`; zero text on image pages → `PDF_SCANNED_NO_TEXT`; zero pages/content → `PDF_EMPTY` — surface these codes verbatim to the frontend.
- FFmpeg on Windows: use full path from config; invoke `subprocess.run(["ffmpeg", ...], shell=False)` only.

## How to run the app
```bash
# Backend (Phase 1+)
cd backend && python -m venv .venv && .\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend
cd frontend && npm install && npm run dev
```
