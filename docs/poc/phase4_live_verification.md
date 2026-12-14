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

---

## T4 — Live Upload, Ingestion Pipeline & Vector Cleanup (`phase4/upload-live`, PR #24)

### 1. Live Mixed-Batch Multi-File Upload (`POST /api/v1/workspaces/{wid}/documents`)
Executed in disposable scratch workspace `T4 Upload Probe` (`T4UP01`, leaving `General Coursework`, Featured, and all seeded subject workspaces untouched):
- **Uploaded (`202 Accepted`):** 5 PDFs (`Unit3_TCP.pdf`, `sparse_low_quality.pdf`, `encrypted_sample.pdf`, `scan_no_text.pdf`, `blank_1page.pdf`).
- **Rejected synchronously (`rejected[]`):**
  - `spoofed_magic.pdf` → `UNSUPPORTED_FILE_TYPE` (`"File failed %PDF- magic header verification."`)
  - `bad_type.txt` → `UNSUPPORTED_FILE_TYPE` (`"Only PDF (.pdf) documents are supported in CampusDocs workspaces."`)

### 2. Observed Background Polling State Transitions (Timestamps vs. Upload Request `t=0`)
| File | `pending` | `extracting` (20%) | `indexing` (55%) | Terminal State | `is_selected` | Pages / Chunks |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `Unit3_TCP.pdf` | `6.865s` | `10.353s` | `11.209s` | **`ready`** (`15.891s`, 100%) | `true` | `8p` / `9 chunks` |
| `sparse_low_quality.pdf` | `6.865s` | `19.262s` | `20.077s` | **`low_quality_warning`** (`21.893s`, 100%) | `true` | `3p` / `3 chunks` |
| `encrypted_sample.pdf` | `6.865s` | `25.216s` | — | **`failed`** (`26.164s`, `PDF_ENCRYPTED`) | `false` | `0p` / `0 chunks` |
| `scan_no_text.pdf` | `6.865s` | `29.479s` | — | **`failed`** (`30.283s`, `PDF_SCANNED_NO_TEXT`) | `false` | `0p` / `0 chunks` |
| `blank_1page.pdf` | `6.865s` | `33.546s` | — | **`failed`** (`34.373s`, `PDF_EMPTY`) | `false` | `0p` / `0 chunks` |

### 3. `is_selected` Retrieval Scope Persistence & Atomic Document Deletion (POC-5 Cleanup)
- Toggled `is_selected=false` (`PATCH .../documents/{did}`) → verified persistence across `GET .../documents`. Running `POST .../query` with all active docs unchecked returned **`400 NO_ACTIVE_SOURCES`**.
- Re-selected `Unit3_TCP.pdf` (`is_selected=true`) → `POST .../query` (`"What is the RTO formula in TCP?"`) returned **`200 OK`** citing `('Unit3_TCP.pdf', 4)`.
- Deleted `Unit3_TCP.pdf` (`DELETE .../documents/{did}` → **`204 No Content`**) and asserted: ChromaDB `campusdocs_chunks` residual vectors for `document_id = 0`, PostgreSQL `Document = null`, `DocumentPage count = 0`, disk file exists `= false`.
- Cleaned up scratch workspace `T4 Upload Probe` (`DELETE 204`, Chroma residual `workspace_id` vectors `= 0`).

### 4. Live Chrome `DocumentsManagerPage` Verification (`b4288ae1`)
- Verified `CS302` (`6th Semester — Computer Networks`) UploadDropzone modal, `Midterm_QuestionBank.pdf` (`LOW QUALITY` badge / `4p · Sparse text` indicator), `Scanned_Handwritten_Notes.pdf` (`PDF_SCANNED_NO_TEXT`, disabled checkbox & `Unavailable for chat`), and `CS304` `Locked_ExamKey_2025.pdf` (`PDF_ENCRYPTED` + `"This PDF is password-protected. Please upload an unlocked copy."`).
- Unchecked `Unit3_TCP.pdf` (`PATCH 200`, `4 active in chat`), reloaded browser across navigation, confirmed unchecked state persisted, then toggled `Unit3_TCP.pdf` back ON (`200`, restored `5 active in chat`).
- Noted frozen-UI findings for report: mid-session JWT expiry on checkbox toggle triggers an unhandled promise rejection in `DocumentsManagerPage` (cleared token -> clean redirect on reload), and `UploadDropzone` displays literal backticks around `` `.pdf` ``.

---

## T5 — Live Viewer, Citations, `?access_token=` Streaming & Selection Quick-Bar (`phase4/viewer-citations-live`, PR #25)

### 1. API Contract Verification (`DocumentPageContent` & `?access_token=`)
- `GET /api/v1/workspaces/{wid}/documents/{did}/pages/2` (`Unit4_Deadlocks_Bankers.pdf`): **`200 OK`** returning all 9 `DocumentPageContent` keys (`cleaned_text`, `course_header`, `document_id`, `file_name`, `page_number`, `paragraphs`, `quality_flag`, `section_title`, `total_pages`).
- `GET /api/v1/workspaces/{wid}/documents/{did}/file?access_token=<valid_jwt>`: **`200 OK`**, `content-type: application/pdf`, `b'%PDF-1.7'`.
- `GET /api/v1/workspaces/{wid}/documents/{did}/file?access_token=bad.jwt.token`: **`401 AUTH_UNAUTHORIZED`** (`"Invalid or expired authentication token."`).

### 2. End-to-End Chrome Citation-Jump & Quick-Action Trace (`2d306eca`)
1. **Initial state (`CS306` Split PDF Workspace):** Loaded `(EXAM READY ANS) Operating Systems`; `PdfViewerPane` initially displayed `CPU_Scheduling_Algos.pdf` (**Page 1 of 4**, `GET .../pages/1` → `200`).
2. **Citation click & page jump:** Opened stored conversation `"Step through Banker’s safety algorithm on an"` and clicked citation chip **`[3] Unit4_Deadlocks_Bankers.pdf · p. 3`**.
   - Network trace: `GET /api/v1/workspaces/0c4520d6-4b17-4c83-9745-31c0df9733ff/documents/6100711d-711d-41ca-aba1-7911d10420e7/pages/3` → **`200 OK`**.
   - UI state: `PdfViewerPane` jumped across documents/pages to **`Unit4_Deadlocks_Bankers.pdf · Page 3 of 4`** (`4.3 Resource-Request Algorithm & RAG Cycle vs Knot`) and rendered the top citation highlight banner (`[3] p. 3` + excerpt + **`Clear citation highlight`** button, which dismissed cleanly on click).
3. **`Raw PDF` `?access_token=` tab:** Verified `Raw PDF` `<a target="_blank">` href points to `GET .../documents/.../file?access_token=<jwt>`; opened in Chrome PDF viewer (`200 application/pdf`, `content-disposition: inline; filename="Unit4_Deadlocks_Bankers.pdf"`), rendering `1 / 4` pages cleanly.
4. **SelectionQuickBar `Explain` grounded query:** Created scratch conversation `6e5aa6fc-3dca-4901-a339-f0ea7d2fe4d3`, toggled `"Select text on PDF page"` → floating `SelectionQuickBar` (`Explain | Summarise | Key Points`) opened → clicked **`Explain`** → `POST .../query` (`200 OK`, carrying `selected_context` `{document_id, file_name, page_number: 3, excerpt, action: "Explain"}`) returned `insufficient_evidence: false` grounded explanation with clickable `[1]` citation (`Unit4_Deadlocks_Bankers.pdf · p. 3`). Deleted only scratch conversation (`DELETE 204`); `0` uncaught JS exceptions.

---

## T6 — Live Chat, Guardrail UI Paths & Voice Wiring (`phase4/chat-live`, PR #26)

### 1. Live Chrome Chat, Cache & Guardrails (`ab2e2ab1` in `CS302`)
- **Conversation CRUD & Search:** Typed `"Reno"` in sidebar search → filtered cleanly to `"How does TCP Reno Fast Recovery differ from..."`; clearing restored all seeded conversations. Created scratch conversation (`POST .../conversations` → `201`, id `57802bd0-486a-4ac8-b1c5-f4a3fc8f13d5`); first query auto-renamed it in the sidebar.
- **Nested `QueryResponse` & Citation Metadata:** Submitted `"What happens in TCP Reno on 3 duplicate ACKs?"` → `POST .../query` **`200 OK`** (`user_message`, `assistant_message`, `cached: false`), rendering `[1] Unit3_TCP.pdf · p. 6` inline and footer citation chips with zero shape shims.
- **Cache Hit Badge:** Repeated identical query → `POST .../query` **`200 OK`** returning `"cached": true`, rendering the **`· Cached hit`** badge in `ChatPanel`.
- **Out-of-Scope Refusal Card:** Submitted `"Who won the 2023 Cricket World Cup?"` → `POST .../query` **`200 OK`** (`insufficient_evidence: true`, `citations: []`), rendering `"Not covered in your selected workspace PDFs"`, **`INSUFFICIENT_EVIDENCE`** badge, and `"Zero citations fabricated · Strict workspace grounding enforced"`.
- **Voice UI Controls:** Confirmed ComposerBar mic button (`Start voice question`), and Settings diagnostics modal showing `SpeechRecognition (Voice Input): SUPPORTED`, `SpeechSynthesis (Audio Overviews): SUPPORTED`, and `"Auto-speak answers after voice questions"` checked (`200 /usage/quota`, `200 /health`). Deleted scratch conversation (`DELETE 204`); all 4 seeded CS302 conversations retained (`0` uncaught JS exceptions).

### 2. Vitest Client-Layer Error Injection & Voice TTS Sanitization (`chatGuardrails.test.tsx`)
- Added `frontend/src/api/chatGuardrails.test.tsx` (`*.test.tsx` allowed under frozen-UI rule):
  - **429 `GEMINI_RATE_LIMITED`:** Injected HTTP `429` (`{error: {code: "GEMINI_RATE_LIMITED", message, details: {retry_after_seconds: 15}}}`) via `apiClient.queryConversation` (`fetch` mock) and verified `ChatPanel` renders the `role="alert"` cooldown banner (`"Gemini Free-Tier Rate Limit (429)"`, `"GEMINI_RATE_LIMITED"`, `"Auto-retrying in 15s"`).
  - **502 `GEMINI_UPSTREAM_ERROR`:** Injected HTTP `502` (`{error: {code: "GEMINI_UPSTREAM_ERROR", message}}`) via `apiClient.queryConversation` with `input_mode: "voice"` and asserted friendly error message mapping without activating the 429 cooldown banner, plus verified `input_mode: "voice"` JSON serialization and `[n]` citation stripping (`content.replace(/\[\d+\]/g, "")`).
- **Gates:** `pytest -q` → **42 passed**; `npm run lint` → **0 errors**; `npm run test` → **14 passed** (3 test files).

---

## T7 — Live Quota Telemetry & Phase-5 Media Graceful Degradation (`phase4/quota-media`, PR #27)

### 1. Live Quota Display (`Settings & Diagnostics`)
- Verified `GET /api/v1/usage/quota` → **`200 OK`** (`{"model":"gemini-3.5-flash-lite","tier":"Free Tier","rpm_used":0,"rpm_limit":15,"rpd_used":24,"rpd_limit":1500,"tpm_used":0,"tpm_limit":250000,"cache_hit_rate":0.0625,"last_429_at":null}`) and `GET /api/v1/health` → **`200 OK`**.
- `SettingsModal` displays live telemetry: `gemini-3.5-flash-lite · Free Tier`, `Requests / Minute (RPM): 0 / 15`, `Requests / Day (RPD): 24 / 1500`, `Response Cache Hit Rate: 6% saved`, and `LIVE FASTAPI / DB: connected · ChromaDB: connected · FFmpeg: available`. *(Contract note: backend returns `tpm_used`/`tpm_limit`, while frozen `SettingsModal.tsx` displays RPM/RPD/cache hit rate without a separate TPM row.)*

### 2. Phase-5 Audio Overview & Explainer Video Graceful Degradation (`client.ts`)
- Guarded `generateAudioOverview`, `createExplainerVideo`, and `getMediaArtifact` inside `frontend/src/api/client.ts` when `!USE_MOCK_API` to reject cleanly with a `"will be available in Phase 5."` `CampusDocsApiError` before issuing HTTP requests, while keeping `getMediaArtifacts` (`GET /workspaces/{wid}/media` → `200 OK`) live.
- Verified in live Chrome (`e2709413` on `CS302`):
  - Clicking per-message **Audio Overview** displayed toast `"Audio Overview generation will be available in Phase 5."` with **0 HTTP `404` requests** (`235` requests before/after).
  - Opening **Explainer Video Studio** (`StudioDrawer`) and clicking `Create` (both manual topic and per-message prefill) displayed toast `"Explainer Video generation will be available in Phase 5."`, kept `StudioDrawer` visible/responsive, and fired **0 HTTP `404` requests** (`0` uncaught JS console errors).
- Updated `docs/poc/phase4_contract_audit.md` and added live-mode assertions to `frontend/src/api/client.test.ts`.
- **Gates:** `pytest -q` → **42 passed**; `npm run lint` → **0 errors**; `npm run test` → **15 passed** (`3` files).
