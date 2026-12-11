# CampusDocs

**CampusDocs: A Multi-Document Retrieval-Augmented Generation (RAG)-Based Academic Knowledge Assistant with Voice Interaction and AI-Generated Explainer Content**

## Repository Layout

- `frontend/` — React 19 + TypeScript + Vite + Tailwind CSS v4 SPA (verified baseline)
- `backend/` — Python + FastAPI REST API, PostgreSQL ORM/migrations, ChromaDB & Gemini RAG services
- `scripts/` — Reproducible POC scripts (`extract_pdf.py` for POC-1 → POC-4 walking skeleton)
- `docs/specs/` — Governing specifications (`PRD.md`, `Architecture.md`, `Design.md`, `Phases.md`, `Rules.md`, `REA-1..3`)
- `docs/assets/` — UI mockups (`mockups/`) and architecture/data-flow diagrams (`diagrams/`)
- `docs/source-reports/` — Official departmental progress report and development roadmap guide
- `docs/poc/` — Proof-of-concept observations and empirical tuning logs
- `data/` — Gitignored runtime PDFs, ChromaDB vectors, and generated media artifacts

## Quick Start

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

### Backend & Phase 1 Walking Skeleton

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```

Configure root `.env` from `.env.example` (`DATABASE_URL`, `JWT_SECRET_KEY`, `GEMINI_API_KEY`) before running live backend services or `POC-4`.
