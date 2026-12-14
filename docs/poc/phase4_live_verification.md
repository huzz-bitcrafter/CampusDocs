# CampusDocs — Phase 4 Live Integration Verification Log (`T1–T7`)

> **Environment:** Backend `uvicorn app.main:app --port 8000` · Frontend Vite `http://localhost:3000` (`VITE_USE_MOCK_API="false"`, `VITE_API_BASE_URL="http://localhost:8000/api/v1"`)  
> **Database / Vectors:** Live PostgreSQL (`alembic` head `cece6c217eb6`) + ChromaDB (`campusdocs_chunks`) + Gemini (`gemini-3.5-flash-lite` / `gemini-3.1-flash-lite`)

---

## T1 — Live Env & CORS Preflight Verification (`phase4/live-env`, PR #21)

- **`frontend/.env.local` created** (`VITE_USE_MOCK_API="false"`, `VITE_API_BASE_URL="http://localhost:8000/api/v1"`), gitignored via `frontend/.gitignore:7:.env*`.
- **Effective backend `CORS_ORIGINS`:** `['http://localhost:3000', 'http://localhost:5173']`.
- **Live HTTP Exchange (`http://localhost:8000/api/v1/health`):**
  - `OPTIONS /api/v1/health` (`Origin: http://localhost:3000`, `Access-Control-Request-Method: GET`, `Access-Control-Request-Headers: authorization,content-type`) → **`200 OK`**
    - `access-control-allow-origin: http://localhost:3000`
    - `access-control-allow-credentials: true`
    - `access-control-allow-methods: DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT, QUERY`
  - `OPTIONS /api/v1/health` (`Origin: http://localhost:5173`, `Access-Control-Request-Method: GET`) → **`200 OK`** (`access-control-allow-origin: http://localhost:5173`)
  - `GET /api/v1/health` (`Origin: http://localhost:3000`) → **`200 OK`** (`access-control-allow-origin: http://localhost:3000`), payload:
    ```json
    {
      "status": "ok",
      "db": "connected",
      "chroma": "connected",
      "ffmpeg": "available",
      "gemini_configured": true,
      "mode": "live"
    }
    ```

---

## T2 — Live Auth Flow Verification (`phase4/auth-live`, PR #22)

Verified end-to-end in live Chrome via `chrome-devtools` on `http://localhost:3000/` against `uvicorn` `:8000` (`t2_auth_941723@campus.edu`):

| Case | Observed HTTP Trace | `localStorage` (`campusdocs_access_token`) | Observed UI State |
| :--- | :--- | :--- | :--- |
| Clean live `AuthPage` | `GET /api/v1/auth/me` → `401` | `null` | Displays `http://localhost:8000/api/v1`; mock Demo Student button hidden (`0` JS crashes) |
| Register → auto-login | `POST /api/v1/auth/register` → `201`; `GET /workspaces` → `200`; `POST /workspaces` → `201` | Present (`269` chars, JWT) | Transitioned to `WorkspacesHomePage` with starter workspace `General Coursework`; badge `T2 Auth Student` |
| Page reload persistence | `GET /auth/me` → `200`; `GET /workspaces` → `200`; `GET /usage/quota` → `200` | Retained (`269` chars) | Remained signed in cleanly on `WorkspacesHomePage` |
| Logout & duplicate email | `POST /auth/logout` → `204`; `POST /auth/register` → `409` (`AUTH_EMAIL_EXISTS`) | Cleared (`null`) | Returned to `AuthPage`; `[role="alert"]` rendered `"An account with this email already exists."` |
| Wrong password login | `POST /auth/login` → `401` (`AUTH_UNAUTHORIZED`) | `null` | `[role="alert"]` rendered `"Invalid email or password."` |
| Expired/invalid JWT reload | `GET /api/v1/auth/me` → `401` (`AUTH_UNAUTHORIZED`) | Auto-cleared to `null` | Clean redirect to `AuthPage`; `0` uncaught JS/React exceptions |

---

## T3 — Live Workspace CRUD, Customization, Catalog Alignment & Cascade Delete (`phase4/workspaces-live`, PR #23)

### 1. Live UI Customization & Cascade Deletion (Chrome + FastAPI + PostgreSQL + ChromaDB)
- **8 WorkspaceIconKey variants + customization persistence:** Verified all 8 `WorkspaceIconKey` icons (`scroll`, `satellite`, `rocket`, `matrix`, `clapper`, `circuit`, `waveform`, `sigma`) via integration suite (`test_workspace_all_icons_customization_and_full_cascade_delete`) and live Chrome on `http://localhost:3000/`.
- **Cover image upload & magic-byte validation:** Validated PNG/JPG `POST /api/v1/workspaces/{wid}/cover` (`200 OK`, `naturalWidth=160` preview + reload retention) and confirmed invalid image magic-byte spoof rejected (`400 UNSUPPORTED_FILE_TYPE`, `[role="alert"]`).
- **Custom summary, featured, archive & linked workspaces:** Confirmed `use_custom_summary` / `custom_summary` toggle (`PATCH 200`, `"Pinned summary · 0 Gemini tokens used"`), `Subject archives` filter tab (`Digital Electronics`, `Signals & Systems`, `Engineering Mathematics`), Featured cards (`Computer Networks & TCP/IP Reference Pack`, `DBMS Internals & Transaction Recovery`, `Digital Signal Processing Complete Notes`, `Operating Systems Kernel & Memory Syllabus`) with exact publishers (`ECE Dept · Prof. Nair`, `IEEE Computer Society`, `MIT OpenCourseWare`, `GATE CS Archive`), `linked_workspace_id` click navigation, and computed `doc_count`/`max_docs`.
- **Disposable Cascade Delete (Starter `General Coursework` & Featured untouched):** Deleted temporary scratch workspace `1e78a8a9-b7f1-4149-b3bb-2b557488322f` (`DELETE 204`) and asserted post-delete: PostgreSQL `Workspace = None`, `Document = 0`, ChromaDB `campusdocs_chunks` count for `workspace_id = 0`.

### 2. Catalog Alignment & RAG Overview Fix (`llm_service.py` + `rag_service.py`)
- Scanned `C:\Users\User\Downloads\campusdocs\src` via `/reverse-engineer-anything` (`analyze_javascript_application`) and added `scripts/seed_demo_workspaces.py` (runtime ingestion, zero committed binaries/PDFs per `Rules.md §6`) to align starter, 8 recent, and 4 featured workspaces, domain PDFs (`CS302`, `CS304`, `CS306`, `EC401`, `EC501`, `EC701`, `EC302`, `EC404`, `MA202`, `STUDY101`), negative fixtures (`Midterm_QuestionBank.pdf` sparse `low_quality_warning`, `Scanned_Handwritten_Notes.pdf` `PDF_SCANNED_NO_TEXT`, `Locked_ExamKey_2025.pdf` `PDF_ENCRYPTED`), and `12` real Gemini-grounded stored conversations.
- Diagnosed and resolved false `INSUFFICIENT_EVIDENCE` (`model_name="precheck-bypass"`) on generic UI suggestion queries such as `"List key formulas and definitions with exact PDF page citations."`: updated `RagService.answer_query` to anchor study-overview queries (`_OVERVIEW_QUERY_RE`) to active document stems without bypassing Gemini's `INSUFFICIENT_EVIDENCE` refusal guard (`test_citation_validator.py`), while preserving strict `MIN_SIMILARITY_THRESHOLD = 0.28` precheck bypass for standard/out-of-scope queries.
- Verified in live Chrome (`browser` QA): `General Coursework` + 4 Featured + 8 Recent + `CS306` Banker's algorithm answer (`[1]`–`[5]` citations, no error banner) + `CS302` 6 sources + 4 grounded chats (`0` uncaught JS exceptions on clean verification tab).

### 3. Test Gates (`Rules.md §4.3`)
- `pytest -v`: **42 passed in 142.01s** (includes `test_poc5_workspace_isolation_and_deletion_cleanup`, `test_citation_validator*`, `test_rag_pipeline`, `test_workspace_cascade`).
- `npm run lint`: **0 errors**; `npm run test`: **11 passed** (`vitest`); `git diff --stat 62a7016..HEAD -- frontend/src`: **empty (0 UI files touched)**.
