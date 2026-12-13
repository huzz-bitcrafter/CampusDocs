# CampusDocs — Implementation Phases & Weekly Schedule

> **Schedule Source:** Mapped directly to `CampusDocs_Development_Roadmap_Guide.pdf` (§2 Table 1, §3 Table 2, §6 POC-1..POC-8, §7 Table 4, §9 First Coding Task) and `CampusDocs_Project_Progress_Report.pdf` (§6 Table 3).  
> **Schedule Window:** Core `W1–W9` (`30 Nov 2026 – 31 Jan 2027`), with an explicit post-W9 institutional evaluation/v2 buffer (`Feb–Mar 2027`) if final department defense is scheduled later *(PRD §10)*.  
> **Related Documents:** [PRD.md](./PRD.md) · [Architecture.md](./Architecture.md) · [Rules.md](./Rules.md) · [Design.md](./Design.md)

---

## Cut-Line & Execution Policy *(Guide §1, §3, §7)*

1. **MVP-First Rule:** Phases 1–4 (`W1–W6`) deliver the complete, verified RAG MVP before any Phase 5 voice/audio/video work starts.
2. **Weekly Exit Gate:** Weeks run Monday–Sunday. Work advances only when the current week's exit criteria are met; missed criteria are resolved at the weekly team sync before adding new scope.
3. **Agreed Cut-Line:** If any December week slips by **more than 3 days**, Week 8 explainer-video work (`POC-8`) is reduced to **narrated slides without FFmpeg MP4 assembly**, protecting Phase 6 integration testing and the core RAG demonstration.

---

## Phase 1 — Project Foundation & Walking Skeleton (`W1: 30 Nov – 6 Dec 2026`)

- **Goal:** Submit the Preliminary Progress Report (1 Dec 2026), stand up the repository and environment scaffolding, verify database connectivity, and retire the highest-risk RAG assumptions immediately via the **Recommended First Coding Task** (`POC-1` through `POC-4` as one connected script).
- **Primary Owners:** All 4 team members pairing on the walking skeleton *(Guide §9)*; Member 1 & Member 2 finalize scaffolding.
- **Task List:**
  1. **Task 0 (Mandatory First Action):** Create `Memory.md` at the repo root from the template at the bottom of this file, and update it after every working session.
  2. **Submit Preliminary Progress Report** (1 Dec 2026) and initialize GitHub repository with `backend/`, `frontend/`, `docs/`, `docs/poc/`, `data/`, `scripts/`, `.gitignore`, `.env.example`, and `README.md`, enabling `main` branch protection rules (`Rules.md §5`).
  3. **Scaffold Backend & Frontend:** Create Python `venv` with pinned `backend/requirements.txt` (`pymupdf`, `sentence-transformers`, `chromadb`, `fastapi`, `uvicorn`, `google-genai`, `sqlalchemy`, `psycopg`), verify `GET /api/v1/health` and PostgreSQL connectivity, and scaffold React + TypeScript + Vite + Tailwind app shell in `frontend/`.
  4. **Recommended First Coding Task (`Guide §9` — Walking Skeleton `POC-1` -> `POC-4`):**
     - Write `scripts/extract_pdf.py` to extract page-wise JSON records (`page_number`, `text`) from 2–3 real course PDFs (5–20 pages each, including two-column/table/low-quality samples) using PyMuPDF (`POC-1`).
     - Extend the script to chunk pages into `~800–1000` characters with `100–150` characters overlap (targeting `900` / `120`), preserving `{file_name, page_number, chunk_id}` metadata.
     - Embed chunks with Sentence Transformers (`all-MiniLM-L6-v2`), measure dimension/timing, verify same-topic vs. cross-topic cosine similarity (`POC-2`), and store vectors + metadata in ChromaDB.
     - Run 3 prepared multi-document queries and verify top-5 chunks come from >=2 PDFs with intact metadata (`POC-3`).
     - Configure `.env` with `GEMINI_API_KEY` (server-side only, never committed), call **Gemini API (free tier)** with grounded prompt + top-k passages, verify 3 cited answers match real chunk metadata, and confirm 1 deliberately out-of-scope question triggers an explicit insufficient-evidence refusal (`POC-4`).
     - Save sample scripts, outputs, chosen chunk size, and observations in `docs/poc/` and `README.md`.
- **Files / Components Touched:** `Memory.md`, `README.md`, `.gitignore`, `.env.example`, `backend/requirements.txt`, `backend/app/main.py`, `backend/app/core/config.py`, `backend/app/api/v1/health.py`, `frontend/package.json`, `scripts/extract_pdf.py`, `docs/poc/`.
- **POC Tests Passed:** `POC-1` (Page-preserving PDF text extraction), `POC-2` (Chunk embedding generation), plus walking-skeleton baseline of `POC-3` and `POC-4`.
- **Acceptance Criteria & W1 Demo Checkpoint:**
  - Repo live with branch protection; frontend & backend boot locally and connect to PostgreSQL.
  - `POC-1`: Page counts match source PDFs; `>= 95%` of pages yield non-empty text; `0` page reordering.
  - `POC-2`: All sample chunks embed without errors; same-topic similarity clearly exceeds cross-topic pairs.
  - Walking skeleton prints accurate `[file_name, p. N]` cited Gemini answers for 3 queries and declines 1 out-of-scope query.

---

## Phase 2 — Workspace & Document Management (`W2–W3: 7 – 20 Dec 2026`)

- **Goal:** Build authenticated user accounts, subject-specific workspaces with backend-enforced isolation, PostgreSQL schema/migrations, private PDF upload/validation/extraction/cleaning, and document deletion with full vector cleanup.
- **Primary Owners:** Member 2 (Backend & DB), Member 3 (PyMuPDF & Vector Isolation), Member 1 (Auth/Workspace UI shells).
- **Task List:**
  - **Week 2 (`7–13 Dec`):**
    1. Define SQLAlchemy models (`users`, `workspaces`, `documents`, `document_pages`, `conversations`, `messages`, `media_artifacts`, `api_usage_logs`) and run initial Alembic migration.
    2. Implement `POST /api/v1/auth/register`, `login`, `logout`, `GET /me` with hashed passwords and JWT/session middleware (`AUTH_UNAUTHORIZED` on missing/invalid tokens).
    3. Implement Workspace CRUD (`/api/v1/workspaces`) enforcing `workspace.user_id == current_user.id`.
    4. Run formal **`POC-3`** (multi-document retrieval across workspace PDFs) and **`POC-5`** (index two subject sets under Workspace A & Workspace B; prove unfiltered query leaks while server-side `workspace_id` filter yields `0` cross-workspace chunks).
  - **Week 3 (`14–20 Dec`):**
    5. Implement private `StorageService` (`data/uploads/{workspace_id}/{document_id}.pdf`) and `POST /api/v1/workspaces/{wid}/documents` enforcing `.pdf` extension, `application/pdf` MIME, `%PDF-` magic header, `<= 25 MB` size `[ASSUMPTION]`, and `< 50` workspace docs `[REA-1]`.
    6. Implement background `pdf_service.py`: page-wise PyMuPDF extraction, repeated header/footer + whitespace cleaning, `low_quality_warning` detection, and clear rejection of encrypted (`PDF_ENCRYPTED`), empty (`PDF_EMPTY`), and image-only scanned PDFs (`PDF_SCANNED_NO_TEXT`) `[REA-1]`.
    7. Implement `PATCH /documents/{did}` (`is_selected` toggle) `[REA-1]`, authenticated `GET /documents/{did}/file`, and `DELETE /documents/{did}` removing DB rows, disk PDF, and ChromaDB chunks (`where={"document_id": did}`).
    8. Start weekly indexing-time measurement (`Guide §8 Table 5`).
- **Files / Components Touched:** `backend/app/db/models.py`, `backend/alembic/versions/*`, `backend/app/core/security.py`, `backend/app/core/errors.py`, `backend/app/api/v1/auth.py`, `workspaces.py`, `documents.py`, `backend/app/services/storage_service.py`, `pdf_service.py`, `vector_service.py`, `backend/tests/unit/*`, `backend/tests/security/test_workspace_isolation.py`.
- **POC Tests Passed:** `POC-3` (Multi-document semantic retrieval), `POC-5` (Workspace isolation).
- **Acceptance Criteria & W2/W3 Demo Checkpoints:**
  - **W2 Exit:** User registers, logs in, creates/renames/deletes workspaces; `POC-3` & `POC-5` pass with `0` cross-workspace chunks.
  - **W3 Exit:** Multi-PDF upload -> extraction -> page storage -> indexing -> deletion works end-to-end; encrypted/empty/scanned PDFs fail loudly with clear codes; deleting a document leaves `0` vectors in ChromaDB.

---

## Phase 3 — Production RAG Pipeline & Gemini Guardrails (`W4–W5: 21 Dec 2026 – 3 Jan 2027`)

- **Goal:** Harden chunking, batch Sentence Transformers indexing, workspace-scoped ChromaDB retrieval, Gemini free-tier rate-limited answering, deterministic `CitationValidator`, and calibrated insufficient-evidence detection.
- **Primary Owners:** Member 3 (RAG & Gemini Integration), Member 2 (API & Caching/Usage Logs), Member 1 (Begins Chat API wiring in W5).
- **Task List:**
  - **Week 4 (`21–27 Dec`):**
    1. Productionize `chunking_service.py` using W1 POC-2 tuned parameters (`900` chars / `120` overlap) and canonical metadata (`workspace_id`, `document_id`, `file_name`, `page_number`, `chunk_id`, `chunk_index`, `char_start`, `char_end`).
    2. Productionize `embedding_service.py` (batch encoding `all-MiniLM-L6-v2`) and `vector_service.py` (`where={"$and": [{"workspace_id": wid}, {"document_id": {"$in": active_ids}}]}`).
    3. Run formal **`POC-4`** (grounded Gemini answering + citation match) and **`POC-6`** (3+ out-of-scope questions returning explicit insufficient-evidence refusal; empirically calibrate `MIN_SIMILARITY_THRESHOLD`).
  - **Week 5 (`28 Dec – 3 Jan`):**
    4. Implement `GeminiClient` (`llm_service.py`) strictly targeting Gemini API free tier with sliding-window RPM/TPM limiter, bounded exponential backoff (`429`/`503`), prompt token cap (`top_k = 5`), response caching in `messages.query_cache_key`, and `api_usage_logs` recording.
    5. Implement `rag_service.py` with `CitationValidator`: verify every `[n]` marker maps strictly to retrieved ChromaDB chunks, build structured `citations[]` from chunk metadata, and route low-similarity / ungrounded queries to `insufficient_evidence = true`.
    6. Implement conversation endpoints (`GET/POST/DELETE /conversations`, `POST /conversations/{cid}/query`) and start frontend Chat UI integration.
- **Files / Components Touched:** `backend/app/services/chunking_service.py`, `embedding_service.py`, `vector_service.py`, `llm_service.py`, `rag_service.py`, `backend/app/api/v1/chat.py`, `backend/tests/integration/test_rag_pipeline.py`, `docs/poc/poc4_poc6_report.md`.
- **POC Tests Passed:** `POC-4` (Grounded answer generation with citations), `POC-6` (Insufficient-evidence detection).
- **Acceptance Criteria & W4/W5 Demo Checkpoints:**
  - **W4 Exit:** Top-k retrieval returns relevant multi-document passages with 100% complete metadata; `POC-4` & `POC-6` logged and passing.
  - **W5 Exit:** `POST /query` returns grounded answers with validated document + page citations, explicitly declines out-of-scope questions, and handles simulated `429` cleanly without crashing.

---

## Phase 4 — Frontend–Backend Integration & Core MVP (`W5–W6: 28 Dec 2026 – 10 Jan 2027`)

- **Goal:** Deliver the complete end-to-end CampusDocs web application matching the layout of `CampusDocUIdemo3.webp` and Document Manager views (`CampusDocUIdemo1.webp`, `CampusDocUIdemo2.webp`), passing the **Working MVP Milestone** *(Report §6 Dec Milestone; Guide §3 W6)*.
- **Primary Owners:** Member 1 (Frontend UI/UX), Member 2 & Member 3 (API integration & bug fixes), Member 4 (MVP functional verification).
- **Task List:**
  1. Build Auth pages (`AuthPage`) and persistent **Dark Icon Rail + Conversation Sidebar + Top Header Bar** (`CampusDocUIdemo3.webp`), displaying `Gemini · Free Tier`, active source count (`"N sources"` `[REA-1]`), and light/dark theme toggle.
  2. Build **Documents Manager** (`DocumentsManagerPage` matching `CampusDocUIdemo1.webp` Grid & `CampusDocUIdemo2.webp` List) with drag-and-drop `UploadDropzone`, status polling (`pending` -> `extracting` -> `indexing` -> `ready` / `failed`), `low_quality_warning` banner, search/filters, per-source inclusion checkboxes `[REA-1]`, and delete confirmation with toast notifications.
  3. Build **Center PDF Viewer Pane** (`PdfViewerPane` via `pdfjs-dist` / `react-pdf`) streaming authenticated `/file`, bottom `< Page X of Y >` + zoom + search bar, and floating text-selection `Explain | Summarise | Key Points` quick-action toolbar (`CampusDocUIdemo3.webp`).
  4. Build **Right Chat Panel** (`ChatPanel`) with inline `[1]`, `[2]` citation chips, hover excerpt popovers `[REA-2]`, click-to-jump PDF page navigation + highlight banner, explicit insufficient-evidence cards, Gemini rate-limit cooldown banner, and multiple conversations per workspace (`+ New Conversation`, search, rename/delete).
  5. Record baseline indexing/latency targets at the start of Week 6 (`Guide Table 4`).
- **Files / Components Touched:** `frontend/src/api/*`, `frontend/src/types/*`, `frontend/src/components/layout/*`, `frontend/src/components/documents/*`, `frontend/src/components/viewer/*`, `frontend/src/components/chat/*`, `frontend/src/components/common/*`, `frontend/src/pages/*`, `frontend/src/**/*.test.tsx`.
- **POC Tests Passed:** Regression verification of `POC-1` through `POC-6` inside the live web UI.
- **Acceptance Criteria & Phase 4 MVP Demo Checkpoint (`W6 Exit`):**
  - **Full MVP Live Demo:** Register/login -> create two subject workspaces -> upload multi-page PDFs (and reject an encrypted/scanned PDF) -> toggle active sources -> ask multi-document questions -> click inline citations `[1]` and watch center PDF viewer jump to the exact page -> highlight PDF text and trigger `Explain` -> ask an out-of-scope question and verify explicit refusal -> delete a document and verify its facts vanish.
  - **Hard Gate:** Phase 5 does NOT begin until this checkpoint passes cleanly.

---

## Phase 5 — Voice Interaction, Audio Overviews & Explainer Video (`W7–W8: 11 – 24 Jan 2027`)

- **Goal:** Implement live browser voice interaction, per-answer Audio Overview playback, and the source-grounded FFmpeg explainer video prototype without destabilizing the verified Phase 4 MVP.
- **Primary Owners:** Member 4 (Voice, Audio, Video & Testing), Member 1 (Voice/Audio/Video UI controls), Member 3 (Gemini storyboard & summary prompts).
- **Task List:**
  - **Week 7 (`11–17 Jan` — Voice & Audio Overview):**
    1. Run **`POC-7`** across Chrome, Firefox, and Edge to verify Browser `SpeechSynthesis` intelligibility, academic terms, pause/replay/stop controls, and text fallback notes.
    2. Build `useVoiceInput` hook wrapping Browser `SpeechRecognition` (`idle | listening | thinking | speaking` UI states, live recognized transcript in composer, permanent text-input availability, feature-detection fallback banner where unsupported).
    3. Build `POST /api/v1/workspaces/{wid}/messages/{mid}/audio-overview` (`audio_service.py`) generating & caching concise spoken answer scripts via Gemini free tier, paired with `AudioOverviewPlayer` (`Play`, `Pause`, `Replay`, `Interrupt/Stop`, speed toggle `[REA-3]`).
    4. Ensure starting a new microphone capture or clicking `Stop` immediately cancels active TTS playback *(Report §5.4)*.
  - **Week 8 (`18–24 Jan` — Explainer Video Prototype, Subject to Cut-Line):**
    5. Run **`POC-8`**: retrieve topic passages, generate a 4–6 slide JSON storyboard via Gemini, render 1280x720 slides with captions (`Pillow` / HTML-to-image), synthesize narration audio per slide, append a **Source Attribution slide**, and mux a **60–90 second MP4** via FFmpeg.
    6. Integrate `video_service.py` + background job status (`pending` -> `generating` -> `ready` | `failed`) + `POST /explainer-videos`, `GET /media/{aid}`, `GET /media/{aid}/download`, and frontend `ExplainerVideoCard` (`duration · cited sources` `[REA-3]`, inline `<video>` player, download button).
    7. **Cut-Line Trigger Check:** If December slipped >3 days, keep `POC-8` at narrated slides without FFmpeg MP4 assembly *(Guide §3, §7)*.
- **Files / Components Touched:** `backend/app/services/audio_service.py`, `video_service.py`, `backend/app/api/v1/media.py`, `frontend/src/hooks/useVoiceInput.ts`, `useAudioPlayer.ts`, `frontend/src/components/media/*`.
- **POC Tests Passed:** `POC-7` (Spoken audio conversion & cross-browser playback), `POC-8` (Short narrated explainer video MP4 prototype).
- **Acceptance Criteria & W7/W8 Demo Checkpoints:**
  - **W7 Exit:** Spoken questions produce text + interruptible spoken answers; per-answer Audio Overviews play/pause/replay in Chrome & Edge and gracefully fall back to text where speech APIs lack support.
  - **W8 Exit:** Two topics from separate workspaces generate valid 60–90s source-grounded MP4s with matching narration and source attribution slides (`POC-8`).

---

## Phase 6 — Hardening, Test Suites & Final Presentation (`W8–W9: 18 – 31 Jan 2027`, + `Feb–Mar 2027` Buffer)

- **Goal:** Execute the complete four-level testing strategy (`Guide §7 Table 4`), resolve all defects, hit demo performance targets, and deliver the final report and live presentation.
- **Primary Owners:** Member 4 (Test execution & documentation lead) + All 4 members (defect triage, audit, rehearsal).
- **Task List:**
  1. Execute **all 10 Table 4 Test Suites** (`Guide §7`) and log results in `docs/test-log.md`:
     - PDF extraction (page counts, blank/encrypted/scanned rejection),
     - Chunking & indexing (random audit of chunk metadata),
     - Retrieval & multi-document QA (curated multi-PDF question set),
     - Workspace isolation (cross-workspace & direct API bypass attempts -> `0` leaks),
     - **20-answer Citation Accuracy Audit** (`20 / 20` citations match real PDFs & pages; fix any mismatch),
     - Out-of-scope question set (`100%` explicit insufficient-evidence responses),
     - Auth & API security (`401`/`403` checks + automated secret scan of `frontend/dist/`),
     - Cross-browser voice testing (Chrome, Firefox, Edge),
     - Explainer video evaluation (two topics from different workspaces),
     - Performance benchmark (~100-page workspace indexing time & answer latency vs. Week 6 targets).
  2. Fix defects logged with severity/owner; optimize batch embedding sizes and Gemini prompt/cache hit rates.
  3. Complete deployment docs (`Vercel` frontend + Python backend host), final project report, presentation slides, and rehearse live demo (including an offline/rate-limited fallback drill).
  4. **Institutional Schedule Buffer (`Feb–Mar 2027`):** If the department schedules the final-semester project defense in Feb–Mar 2027, use those weeks strictly for mentor-requested polish, extra evaluation test runs, and optional v2 backlog scoping without breaking the verified W9 release tag.
- **Files / Components Touched:** `backend/tests/**/*`, `frontend/src/**/*.test.tsx`, `docs/test-log.md`, `README.md`, deployment configs (`vercel.json`, backend `Dockerfile` / `Procfile`).
- **POC Tests Passed:** Full regression across `POC-1` through `POC-8` + all 10 `Guide Table 4` suites.
- **Acceptance Criteria & Phase 6 Final Demo Checkpoint (`W9 Exit`):**
  - Zero critical/high-severity open defects in `docs/test-log.md`.
  - 20/20 citation audit passes; 0 cross-workspace leaks; 0 secrets in frontend build.
  - Live end-to-end presentation rehearsed and delivered cleanly.

---

## Memory.md Template

> **CRITICAL INSTRUCTION FOR PHASE 1:** **Phase 1, task 0: create `Memory.md` from this template and update it after every working session.** *(Do NOT create `Memory.md` during planning — create it as the very first coding-session step in Phase 1.)*

````markdown
# CampusDocs — Session Memory

> **Rule:** Update this file at the end of every working session (or before handing off to another teammate or AI agent).

## Current state
- **Active Phase / Week:** Phase 1 — W1
- **Repository Status:** Initialized / Not yet initialized
- **Demo Readiness:** Core RAG MVP not yet complete
- **Known Blockers:** None

## Completed
- [ ] Phase 1, Task 0: Created `Memory.md`

## In progress
- [ ] Describe active branch, owner, and current task

## Key decisions with dates
- **2026-12-01:** Adopted strictly Gemini API (free tier) as sole LLM provider (`Rules.md`).
- **2026-12-11 (re-pinned 2026-12-14):** Locked OQ#2 (`gemini-3.5-flash-lite` primary / `gemini-3.1-flash-lite` fallback after live API 404s on the legacy 2.5 Flash series), OQ#3 (server TTS = `piper`), and OQ#4 (`JWT Bearer` HS256); chunking target `900`/`120`, embeddings `all-MiniLM-L6-v2`.

## Next up
1. Next concrete task + owner
2. Follow-up verification / POC test

## Gotchas
- Record PyMuPDF extraction quirks, Windows FFmpeg path notes, ChromaDB filter syntax reminders, or Gemini free-tier RPM/TPM limits discovered in practice.

## How to run the app
```bash
# Backend
cd backend && python -m venv .venv && .\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend
cd frontend && npm install && npm run dev
```
````
