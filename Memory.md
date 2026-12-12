# CampusDocs — Session Memory

> **Rule:** Update this file at the end of every working session (or before handing off to another teammate or AI agent). Phase 1, task 0 per `Phases.md`.

## Current state
- **Active Phase / Week:** Phase 1 — W1 (30 Nov – 6 Dec 2026 window) + Phase 2 Backend Scaffold ready
- **Repository Status:** Monorepo initialized at `C:\Users\User\Desktop\3skills Projects\3skill Project 1\CampusDocs` (`main` @ `ae72dac`, `phase1/walking-skeleton` @ `69df27d`, `phase2/backend-scaffold` @ `6f71d05`). Local git only — pending GitHub remote URL & push.
- **Demo Readiness:**
  - Frontend SPA (`frontend/`, 48 files under `src/`, untouched byte-for-byte vs AI Studio baseline): `tsc --noEmit` 0 errors, `vite build` clean (`dist/`), `7/7` `ragLogic.test.ts` passing, `0` secrets in `dist/`.
  - Phase 1 Walking Skeleton (`scripts/extract_pdf.py`): `POC-1` (`100%` pages on Guide/Report + 3/3 negative PDF error codes), `POC-2` (`all-MiniLM-L6-v2` 384-d unit vectors, `900/120` vs `600/100`), `POC-3` (`2/3` multi-doc queries), and `POC-5` isolation probe (`0` cross-workspace leaks) all passed locally; `POC-4` fail-loudly on missing `GEMINI_API_KEY` verified.
  - Phase 2 FastAPI Scaffold (`backend/app/`): core config/errors/security, all 8 SQLAlchemy ORM models, Pydantic schemas synced with `frontend/src/types/api.ts`, `StorageService`/`PdfService`/`VectorService`, and `/api/v1/{health,usage/quota,auth,workspaces,documents}` routers implemented; `12/12` `pytest` tests passing in `1.91s` (0 warnings).
- **Known Blockers (Manual User Actions Needed):**
  1. Confirm deletion of original `C:\Users\User\Downloads\campusdocs\` folder (preserved safely on disk after copying into `frontend/`).
  2. Provide GitHub repository URL (and authenticate `git push`) to push `main`, `phase1/walking-skeleton`, `phase2/backend-scaffold` and enable branch protection on `main`.
  3. Create root `.env` from `.env.example` with real `GEMINI_API_KEY`, `DATABASE_URL` (PostgreSQL), and `JWT_SECRET_KEY` (>= 48 chars) to run live `POC-4` Gemini calls and Alembic PostgreSQL migrations.
  4. Drop 4 real academic PDFs into `tests/fixtures/pdf/` for full 7-fixture `POC-1..4` verification.

## Completed
- [x] Step 1: Reorganized `PRD and Assets/` (17 files) -> `docs/specs/`, `docs/assets/mockups/`, `docs/assets/diagrams/`, `docs/source-reports/`; removed empty `PRD and Assets/` shell.
- [x] Step 2: Copied AI Studio export -> `frontend/`; removed `metadata.json`, `bun.lock`, `.aistudio/`, 10 hash-identical duplicate assets, and 5 `image_*.png` temp screenshots; moved 2 unique artifacts to `docs/research/`; cleaned `vite.config.ts`, `package.json`, `tsconfig.json`, `README.md`; verified `npm install`, `npm run lint`, `npm run build`, `npx tsx --test src/utils/ragLogic.test.ts` (7/7 passing), and `0` secrets in `frontend/dist/`.
- [x] Step 3: Archived 5 sync-pack files in `docs/specs/_sync/` and synced `Design.md` (exact `src/index.css` Neutral Obsidian Dark + M3 Academic Light tokens + WCAG ratios + Screens D/E + Customize modal), `Architecture.md` (workspaces customization + `client.ts` / `types/api.ts` contract reconciliation), `PRD.md §10` (OQ#2/#3/#4 resolved), `Rules.md` (`piper` TTS + `§5.4` per-feature branch/commit rule), and `Phases.md`.
- [x] Step 4: Initialized `main` (`ae72dac`) and branched `phase1/walking-skeleton`.
- [x] Step 5: Pinned `backend/requirements.txt` (`Rules.md §1.1` stack only), created `.env.example`, built `scripts/extract_pdf.py`, ran `--skip-llm` (`POC-1..3` + `POC-5` isolation probe) and verified fail-loudly on missing `GEMINI_API_KEY`; documented outputs in `docs/poc/`.
- [x] Step 6: Branched `phase2/backend-scaffold`, scaffolded `backend/app/` (`main.py`, `core/`, `db/models.py`, `schemas/`, `services/`, `api/v1/`), and verified `12/12` `pytest` tests passing (`backend/tests/{unit,integration,security}/`).

## In progress
- [ ] Awaiting manual user inputs (GitHub repo URL, `.env` secrets, confirmation to delete `C:\Users\User\Downloads\campusdocs\`) before pushing branches and running live `POC-4` Gemini verification.

## Key decisions with dates
- **2026-12-01:** Strictly Gemini API (free tier) as sole LLM provider (`Rules.md §1.2`).
- **2026-12-11:** Chunking target `900` chars / `120` overlap confirmed as default after `POC-2` benchmark (`33%` fewer chunks, `34%` faster CPU embedding than `600/100`: `1417 ms` vs `2133 ms`, same `2/3` multi-doc retrieval hit-rate).
- **2026-12-11:** Embeddings `all-MiniLM-L6-v2` (384-d unit vectors, local, approved).
- **2026-12-11:** **OQ#2 RESOLVED:** primary `gemini-2.5-flash` (`GEMINI_MODEL`), automatic fallback `gemini-2.5-flash-lite` (`GEMINI_FALLBACK_MODEL`).
- **2026-12-11:** **OQ#3 RESOLVED:** server TTS for `POC-8` narration = `piper` (offline, keyless, CPU) via `TTS_PROVIDER=piper|edge`.
- **2026-12-11:** **OQ#4 RESOLVED:** JWT Bearer HS256 (`PyJWT` + `passlib[bcrypt]` + `bcrypt==4.0.1`), access `60 min`, refresh `7 d` with rotation via `POST /auth/refresh`.
- **2026-12-12:** Palette synced to exact shipped `frontend/src/index.css` (`#0E0E10` obsidian canvas / `#1E1F20` islands / `#282A2C` tiles / `#141416` rail / `#2563EB`+`#8AB4F8`; Light `#F0F3F9` canvas / `#FFFFFF` islands+rail / `#1B57D0` cobalt).
- **2026-12-12:** Frontend API contract synced against `frontend/src/api/client.ts`: `POST /query` returns `{user_message, assistant_message, cached}`; `POST /explainer-videos` takes `{topic, message_id?}`; `GET /workspaces/{wid}/media` returns `MediaArtifact[]` (and `?asset=cover` streams cover image bytes).

## Installed skills — usage instruction (user-directed)
1. At session start, scan installed skill directories (`~\.gemini\antigravity\skills`, `~\.gemini\config\skills`, and `C:\Tools.agent\skills` / `C:\Tools.agents\skills` if present).
2. Use **Gravitas** (`gravitas`) for verification discipline, invariants, and evidence-backed `VERDICT` reporting.
3. Use **gsd-\* skills** (`Get Shit Done v1.42.3`) for plan -> execute -> verify checkpoints.
4. **Ralph (`snarktank/ralph`)** only for long autonomous batch runs — never one-off edits.
5. **Zoo Code** for research if needed; **REA (`rea` MCP v7.1.0)** only for explicitly requested product research; **Ghidra** unused for this web project.

## Workflow rules (binding)
- **Per-feature git discipline (`Rules.md §5.4`):** every new feature = new branch + incremental commits (scaffold -> implementation -> tests-green) + push/PR + `Memory.md` update.
- Never commit `.env`, `data/` binaries, AI Studio temp files, or fake demo datasets (`Rules.md §6`).
- After every retrieval/RAG edit, re-run `POC-5` / `POC-4` / `POC-6` regression gates (`Rules.md §4.3`).

## Next up
1. Push `main`, `phase1/walking-skeleton`, `phase2/backend-scaffold` to GitHub and configure `main` branch protection.
2. Add `GEMINI_API_KEY` + PostgreSQL `DATABASE_URL` + `JWT_SECRET_KEY` to root `.env`, run Alembic initial migration, and execute live `python scripts\extract_pdf.py` (`POC-4`) against real course PDFs.
3. Formal W2 `POC-3` + `POC-5` verification on authenticated PostgreSQL-backed routes.

## Gotchas
- Windows: paths contain spaces (`3skills Projects\3skill Project 1`) — ALWAYS quote them in PowerShell.
- Parent folder `3skill Project 1` has its own `.git` (`CampusDocs` has 0 tracked files there); keep CampusDocs `.git` strictly inside `CampusDocs/`.
- `pymupdf==2.2` deprecates `import fitz` (`FutureWarning`) — always use `import pymupdf`.
- `passlib==1.9.6` requires `bcrypt==4.0.1` pinned in `backend/requirements.txt` for clean Python 3.12 bcrypt hashing.
- `huggingface-hub==2.7.0` `hf-xet` CAS endpoint timed out on initial download; `HF_HUB_DISABLE_XET=1` forces standard HTTPS download into `HF_HOME` (`D:\cache\huggingface`). Once cached, `HF_HUB_OFFLINE=1` loads `all-MiniLM-L6-v2` in `<1s` (first cold `sentence_transformers` DLL import on Windows took ~108s).
- `frontend/package.json` updated `"esbuild": "^0.28.0"` so `vite@8.4.2` (`peerOptional ^0.27 || ^0.28`) resolves cleanly without `--legacy-peer-deps`.
- Note on `frontend` tests: `src/utils/ragLogic.test.ts` uses `node:test` (`npx tsx --test src/utils/ragLogic.test.ts`), whereas `"test": "vitest run"` serves Phase 4+ `.test.tsx` React Testing Library suites.
- `WorkspaceHeroBanner.tsx` renders `<img src={workspace.cover_image_url!} />`: when wiring live auth in Phase 4, fetch protected cover blobs with Bearer auth or short-lived signed tokens since plain `<img>` tags do not send `Authorization` headers.

## How to run the app
```powershell
# Backend (Phase 1+)
cd backend
.\.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000

# Backend tests
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Phase 1 walking skeleton
python scripts\extract_pdf.py --skip-llm   # offline POC-1..3 + isolation
python scripts\extract_pdf.py              # live POC-1..4 (needs .env GEMINI_API_KEY)

# Frontend
cd frontend
npm install
npm run dev
npx tsx --test src/utils/ragLogic.test.ts
```
