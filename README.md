<div align="center">

# CampusDocs

**A multi-document RAG academic knowledge assistant — upload your course PDFs, ask questions, and get answers you can trust, with citations down to the exact page.**

`React 19` · `TypeScript` · `Vite` · `FastAPI` · `PostgreSQL` · `ChromaDB` · `Gemini (free tier)` · `PyMuPDF`

![Status](https://img.shields.io/badge/status-Phase%204%20complete-2E7D32)
![Frontend](https://img.shields.io/badge/frontend-frozen%20baseline-0E0E10)
![LLM](https://img.shields.io/badge/LLM-Gemini%20free%20tier%20only-8AB4F8)
![License](https://img.shields.io/badge/license-private%20academic%20project-282A2C)

</div>

![CampusDocs UI preview](docs/assets/mockups/CampusDocUIdemo1.webp)

---

CampusDocs replicates the NotebookLM workflow for university coursework: subject-separated **workspaces**, drag-and-drop **PDF ingestion** with page-preserving extraction, **grounded Q&A** backed by local sentence-transformer embeddings and ChromaDB, and **deterministic `[n]` citations** that name the file and page every claim came from — refusing to answer when the uploaded documents don't contain the evidence. Voice input, spoken answers, Audio Overviews, and a source-grounded explainer-video studio sit on top of the verified RAG core.

Every engineering decision is pinned by the specification set in [`docs/specs/`](docs/specs/) and enforced by the binding rules in [`docs/specs/Rules.md`](docs/specs/Rules.md): Gemini is the sole LLM provider (free tier, server-side key only), workspace isolation is enforced in the backend and vector layer (never in UI filters), and citations are validated against real retrieved chunk metadata — never trusted from model output.

## Features

| Area | What it does | Status |
|---|---|---|
| **Workspaces** | Subject-isolated workspaces (per-user), rename/customize, cover images, custom summaries, cascade delete | Live — Phase 2 merged (PRs #4–#9) |
| **PDF ingestion** | Upload `.pdf` ≤ 25 MB (magic-byte + MIME + size validation), page-preserving PyMuPDF extraction, header/footer cleaning, encrypted / empty / scanned-PDF rejection with clear error codes | Live — background pipeline + status polling (PRs #5–#7) |
| **RAG core** | Deterministic 900/120 chunking → `all-MiniLM-L6-v2` (384-d) → ChromaDB `campusdocs_chunks` → workspace-scoped top-5 retrieval | Verified in POC-2/3/5 |
| **Grounded answers** | Gemini Flash (free tier, model pinned via `GEMINI_MODEL`) with rate-limit handling, response caching, `CitationValidator`, and calibrated insufficient-evidence refusal | Live — Phase 3 merged, verified in live POC-4/6 |
| **Chat** | Multi-conversation history per workspace, inline `[1]` citation chips with hover excerpts, click-to-jump PDF viewer | Live — wired end-to-end (Phase 4 PRs #20–#28) |
| **Voice & media** | Browser speech input/output, per-answer Audio Overviews, explainer-video studio (storyboard → slides → narration → MP4) | Voice & quota live; Audio/Video Phase 5 (graceful toast guard) |
| **Mock ↔ Live** | `VITE_USE_MOCK_API` toggle runs the whole UI against a local mock adapter (zero backend) or the real FastAPI server | Complete — W6-Exit MVP Demo verified (`9/9 PASS`) |

## Architecture

```mermaid
flowchart LR
    subgraph FE["Frontend — React 19 + TS + Vite + Tailwind"]
        UI["Auth · Workspaces · Documents Manager\nPDF Viewer · Chat · Voice · Studio"]
    end
    subgraph BE["Backend — FastAPI"]
        API["/api/v1 REST · JWT auth\nworkspace isolation on every route"]
        SVC["Services: storage · pdf · chunking\nembedding · vector · llm · rag"]
    end
    subgraph DATA["Data & Storage"]
        PG[("PostgreSQL\nusers · workspaces · documents\npages · conversations · messages\nmedia_artifacts · api_usage_logs")]
        CH[("ChromaDB\ncampusdocs_chunks")]
        FS[("data/\nuploads · media · chroma")]
    end
    GEM["Gemini API\n(free tier only)"]
    ST["Sentence Transformers\nall-MiniLM-L6-v2"]

    UI -->|REST + Bearer JWT| API
    API --> SVC
    SVC --> PG & CH & FS
    SVC --> ST & GEM
```

Reference diagrams from [`docs/assets/diagrams/`](docs/assets/diagrams/):

![CampusDocs system architecture](docs/assets/diagrams/campusdocs_system_architecture.png)

![CampusDocs RAG data flow](docs/assets/diagrams/campusdocs_rag_data_flow.png)

Full detail: [`docs/specs/Architecture.md`](docs/specs/Architecture.md).

## Project structure

```text
CampusDocs/
├── README.md                        # this file
├── Memory.md                        # session state log — updated every working session
├── .env.example                     # all config keys, blank values
├── .gitignore                       # node_modules, dist, .env, data/, __pycache__ …
├── backend/
│   ├── requirements.txt             # pinned, Rules.md §1.1 approved packages only
│   ├── app/
│   │   ├── main.py                  # FastAPI app, CORS, routers, error handlers
│   │   ├── core/                    # config (pydantic-settings) · security (JWT) · errors
│   │   ├── db/                      # SQLAlchemy session + 8 ORM models
│   │   ├── schemas/                 # Pydantic DTOs — mirror frontend/src/types
│   │   ├── api/v1/                  # health · auth · workspaces · documents · chat · usage (media gen: Phase 5)
│   │   └── services/                # storage · pdf · vector · llm · rag · citations (Phase 2/3, live)
│   └── tests/                       # unit · integration · security (POC-5 isolation)
├── frontend/                        # frozen AI Studio baseline — no UI rewrites without sign-off
│   ├── src/api/                     # client.ts (typed fetch + Bearer) · mockAdapter · mockData
│   ├── src/components/              # 30 components across layout/documents/viewer/chat/…
│   ├── src/pages/                   # AuthPage · WorkspacesHomePage · WorkspacePage · DocumentsManagerPage
│   ├── src/hooks/                   # useVoiceInput · useAudioPlayer · useTheme · useDocumentPolling
│   ├── src/types/                   # api.ts · workspace.ts — the frozen API contract
│   └── src/utils/                   # ragLogic.ts — chunking/citation logic + tests
├── scripts/
│   └── extract_pdf.py               # walking skeleton: POC-1 → POC-4 (+ POC-5/6 probes)
├── data/                            # gitignored runtime storage: uploads/ · chroma/ · media/
└── docs/
    ├── specs/                       # PRD · Architecture · Design · Phases · Rules + 3 REA findings
    ├── operations/                  # backend operations guide · verification report
    ├── poc/                         # POC outputs & empirical tuning logs
    ├── assets/                      # diagrams/ · mockups/
    ├── source-reports/              # development roadmap guide · progress report (PDF)
    └── research/                    # preliminary report draft · NotebookLM reference
```

## Getting started

**Prerequisites:** Python 3.11+, Node.js 20+, and a PostgreSQL database (local install, [Neon](https://neon.tech), or [Supabase](https://supabase.com) used purely as a Postgres host — see [`docs/operations/CampusDocs_Backend_Operations_Guide.md`](docs/operations/CampusDocs_Backend_Operations_Guide.md)).

**1 — Configure the backend.** Copy `.env.example` → `.env` at the repo root and fill in:

| Key | What it is | Notes |
|---|---|---|
| `GEMINI_API_KEY` | Google AI Studio API key | free tier; server-side only — never in `frontend/` |
| `DATABASE_URL` | Postgres connection string | use the `postgresql+psycopg://` scheme |
| `JWT_SECRET_KEY` | ≥ 48 random chars | generate with PowerShell/OpenSSL |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | re-pinned 2026-12-14 after live 404s; fallback `GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite`; PRD §10 OQ #2 |
| `CHROMA_PERSIST_DIR` / `STORAGE_DIR` | `data/chroma` / `data` | auto-created |
| `CORS_ORIGINS` | `http://localhost:3000,http://localhost:5173` | dev origins |

The backend **fails loudly at boot** on missing critical config — there are no silent fallbacks.

**2 — Run the backend.**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head        # once migrations exist
uvicorn app.main:app --reload --port 8000
```

**3 — Run the frontend.**
```powershell
cd frontend
npm install
npm run dev -- --port 3000  # http://localhost:3000 (Vite dev server)
```

`VITE_USE_MOCK_API="true"` (the default in `frontend/.env.example`) previews the full UI with no backend; set `VITE_USE_MOCK_API="false"` and `VITE_API_BASE_URL="http://localhost:8000/api/v1"` in `frontend/.env.local` (gitignored) to hit the live FastAPI server.

## Testing & POC evidence

| Check | Result | Where |
|---|---|---|
| POC-1 page-preserving extraction | 100% non-empty pages (15/15, 6/6); 3/3 negative fixtures rejected (`PDF_ENCRYPTED`, `PDF_SCANNED_NO_TEXT`, `PDF_EMPTY`) | `scripts/extract_pdf.py`, `docs/poc/` |
| POC-2 chunking + embeddings | 900/120 → 59 chunks in 1417 ms (384-d unit vectors) — chosen over 600/100 (33% fewer chunks, 34% faster) | `docs/poc/` |
| POC-3 multi-doc retrieval | top-5 crosses ≥ 2 PDFs (2/3 formal hit-rate at skeleton stage) | `docs/poc/` |
| POC-5 workspace isolation probe | 0 cross-workspace chunks with the mandatory `workspace_id` filter | `backend/tests/` |
| POC-6 out-of-scope probe | OOS query similarity 0.1957 — below any sane refusal threshold | `docs/poc/` |
| W6-Exit MVP Demo & Baselines | Live `9/9` E2E workflow (`register → workspaces → PDFs → toggle → multi-doc Q&A → citation jump → Explain → OOS refusal → delete vanishes`); indexing `8.2–12.9s`, query miss `5.43s` / hit `2.54s` | `docs/poc/phase4_mvp_demo.md`, `phase4_baseline.md` |
| Frontend | `tsc --noEmit` 0 errors · `15/15` Vitest tests (`ragLogic.test.ts`, `client.test.ts`, `chatGuardrails.test.tsx`) | `npm run lint` & `npm run test` |
| Backend | `pytest -v` — `42` passed (`unit` + `integration` + `security` + live health/auth/cascade) | `backend/tests/` |
| Secret scan | 0 secrets in `frontend/dist/` | Rules §3.1 gate |

## Git workflow

- `main` is protected: changes land via pull requests from feature branches.
- **Every new feature gets its own branch and commit(s)** (Rules.md §5.4): `phase<N>/<kebab-desc>`, `feat/<scope>`, `fix/<scope>`, `docs/<kebab-desc>`.
- Conventional Commits only: `feat|fix|test|docs|refactor|chore|poc(scope): summary`.
- Retrieval/RAG changes must re-pass the POC-5 isolation + citation + refusal regression gates before merge (Rules §4.3).
- `Memory.md` is updated at the end of every working session.

## Documentation map

| Document | Purpose |
|---|---|
| [`docs/specs/PRD.md`](docs/specs/PRD.md) | Product requirements, personas, acceptance criteria, resolved open questions |
| [`docs/specs/Architecture.md`](docs/specs/Architecture.md) | Four-layer architecture, data model, REST contract, Gemini guardrails |
| [`docs/specs/Design.md`](docs/specs/Design.md) | Dual-theme design tokens (Neutral Obsidian Dark / Material 3 Academic Light), wireframes |
| [`docs/specs/Phases.md`](docs/specs/Phases.md) | Week-by-week execution plan, POC gates, cut-line policy |
| [`docs/specs/Rules.md`](docs/specs/Rules.md) | **Binding** engineering rules: approved/forbidden libs, security, testing, git |
| [`docs/operations/CampusDocs_Backend_Operations_Guide.md`](docs/operations/CampusDocs_Backend_Operations_Guide.md) | Day-to-day backend operations for Postgres/Alembic/Chroma (Supabase-transition friendly) |
| [`docs/operations/CampusDocs_Verification_Report.md`](docs/operations/CampusDocs_Verification_Report.md) | Independent verification of the kickoff-plan steps and UI preservation |
| [`Memory.md`](Memory.md) | Live session state: done / in-progress / decisions / gotchas |

## Roadmap

| Phase | Scope (Phases.md) | Target window | Status |
|---|---|---|---|
| 1 — Foundation & walking skeleton | Repo, POC-1→4, empirical chunk tuning | W1 (30 Nov – 6 Dec 2026) | ✅ Done |
| 2 — Workspace & document management | Auth, CRUD, Alembic schema, upload/extract/index/delete | W2–W3 (7 – 20 Dec 2026) | 🔄 In progress (scaffold + tests done) |
| 3 — Production RAG & Gemini guardrails | Rate limiter, caching, CitationValidator, refusal calibration | W4–W5 (21 Dec – 3 Jan 2027) | ⏳ Next |
| 4 — Frontend ↔ backend integration | Wire frozen UI to live API, MVP demo checkpoint | W5–W6 (28 Dec – 10 Jan 2027) | ⏳ Planned |
| 5 — Voice, Audio Overviews, explainer video | Piper TTS, storyboard, FFmpeg MP4 (cut-line guarded) | W7–W8 (11 – 24 Jan 2027) | ⏳ Planned |
| 6 — Hardening & final presentation | 10 test suites, 20/20 citation audit, deployment | W9 (18 – 31 Jan 2027) | ⏳ Planned |

## Security notes

- Gemini and database credentials live **only** in the backend `.env` (gitignored); `.env.example` ships blank placeholders.
- All uploads/media are stored outside any public static path and streamed exclusively through authenticated, workspace-authorized endpoints.
- Every ChromaDB query is forced through `VectorService.query_workspace(...)`, which injects the `workspace_id` filter — direct `collection.query()` calls from routes are forbidden (POC-5).
- Extracted PDF text is sanitized (control-char stripping) and wrapped in explicit data-only context delimiters to resist prompt injection; the frontend never renders model output as raw HTML.

---

*Private academic project — final-semester engineering deliverable, demo window January 2027. See `docs/source-reports/CampusDocs_Development_Roadmap_Guide.pdf` for the institutional schedule.*
