# CampusDocs — Binding Engineering & AI Coding Agent Rules

> **Authority:** Binding rules for all human contributors and AI coding agents working in the CampusDocs repository.  
> **Related Documents:** [PRD.md](./PRD.md) · [Architecture.md](./Architecture.md) · [Phases.md](./Phases.md) · [Design.md](./Design.md)

---

## 1. Approved & Forbidden Technology Rules

### 1.1 Approved Libraries (Our Canonical Stack)
Only install or import packages aligned with [Architecture.md §4](./Architecture.md#4-technology-stack--justifications) *(Report Table 2)*:

- **Backend (`backend/requirements.txt`, pinned versions):**
  - Web & Validation: `fastapi`, `uvicorn`, `pydantic`, `pydantic-settings`, `python-multipart`
  - Auth & Security: `pyjwt`, `pwdlib` (or `passlib[bcrypt]`), `python-dotenv`
  - Database & Migrations: `sqlalchemy`, `alembic`, `psycopg[binary]` (or `psycopg2-binary`)
  - PDF & RAG Pipeline: `pymupdf` (`fitz`), `sentence-transformers` (`all-MiniLM-L6-v2` embeddings only), `chromadb`
  - LLM Client (**Strictly Gemini Only**): `google-genai`
  - Media / Video Prototype (Phase 5): `pillow` or `matplotlib` (slide rendering), `piper` (default, offline, keyless server TTS; `edge-tts` optional via `TTS_PROVIDER`), system `ffmpeg` binary
  - Testing: `pytest`, `pytest-asyncio`, `httpx`
- **Frontend (`frontend/package.json`):**
  - Core: `react`, `react-dom`, `typescript`, `vite`
  - Styling & Icons: `tailwindcss`, `lucide-react`
  - PDF Viewing: `pdfjs-dist` / `react-pdf`
  - Testing: `vitest`, `@testing-library/react`, `@testing-library/jest-dom`

### 1.2 Strictly Forbidden Libraries, Providers & Patterns
1. **NO non-Gemini LLM providers or SDKs:** Do NOT install, import, suggest, configure, or add fallbacks for `openai`, `anthropic`, `azure-ai-*`, `ollama`, `llama-cpp-python`, `vllm`, `huggingface_hub` text-generation LLMs, or `langchain-openai` / `langchain-anthropic` *(User Prompt)*.
2. **NO local LLMs:** Local embedding generation via `sentence-transformers` (`all-MiniLM-L6-v2`) is approved *(Report Table 2; POC-2)*; running local generative LLMs is strictly forbidden.
3. **NO heavy unvetted orchestration or infra bloat:** Do NOT introduce `langchain` (we committed to the lightweight custom Python RAG pipeline per Report Table 2 and [Architecture.md](./Architecture.md)), `llama-index`, `celery`, `redis`, `elasticsearch`, `pinecone`, `weaviate`, `redux`, `mui`, or `antd`.
4. **NO premature Level 3 / v2 dependencies in MVP:** Do NOT add `pytesseract`/OCR engines, flashcard/quiz generators, or `.docx` parsers before Phase 6 completion and mentor sign-off *(Guide §1)*.

---

## 2. Error-Handling & Rate-Limit Policy

1. **Fail loudly at startup on missing critical configuration:** If `GEMINI_API_KEY`, `DATABASE_URL`, or `JWT_SECRET_KEY` is missing or invalid in `.env`, the FastAPI backend must raise an explicit configuration error at boot—never silently fall back to hardcoded keys or fake/stub answers.
2. **Structured error responses only:** Every handled API failure returns a consistent JSON envelope using `AppError` (`backend/app/core/errors.py`):
   ```json
   {
     "error": {
       "code": "PDF_ENCRYPTED",
       "message": "This PDF is password-protected. Please upload an unlocked copy.",
       "details": { "filename": "unit3_notes.pdf" }
     }
   }
   ```
3. **Canonical error codes (`Guide §5, §8`):**
   - `AUTH_UNAUTHORIZED` (`401`), `WORKSPACE_FORBIDDEN` (`403`), `WORKSPACE_LIMIT_REACHED` (`400`)
   - `UNSUPPORTED_FILE_TYPE` (`400`), `FILE_TOO_LARGE` (`413`), `PDF_ENCRYPTED` (`422`), `PDF_EMPTY` (`422`), `PDF_SCANNED_NO_TEXT` (`422`)
   - `NO_ACTIVE_SOURCES` (`400`), `GEMINI_RATE_LIMITED` (`429`), `GEMINI_UPSTREAM_ERROR` (`502`), `VIDEO_FFMPEG_FAILED` (`500`)
4. **Never leak internals to clients:** Log full tracebacks, request IDs, and internal file paths on the server logger (`logging.py`), while returning only safe, student-readable messages to the frontend.
5. **Mandatory Gemini Free-Tier `429` Handling:** All LLM calls must pass through `GeminiClient` (`llm_service.py`) with:
   - Local sliding-window RPM/TPM throttling,
   - Bounded exponential backoff (max 3 retries with jitter) on `429` / `503`,
   - Answer & script caching in PostgreSQL,
   - Explicit `GEMINI_RATE_LIMITED` (`429`) surface to the user if quota remains exhausted—**never** substitute fabricated answers.

---

## 3. Security Rules *(Guide §5, §7 Table 4)*

1. **Secrets belong strictly in `.env`:**
   - Never commit `.env`, API keys, JWT secrets, or DB passwords. Commit `.env.example` with blank placeholders only.
   - Never reference `GEMINI_API_KEY` or backend secrets inside `frontend/` or any `VITE_*` variable.
   - Phase 6 CI/verification must scan the compiled `frontend/dist/` bundle to prove `0` secrets exist client-side *(Guide Table 4)*.
2. **Backend-enforced workspace isolation (`POC-5`):**
   - Every workspace, document, chat, and media route must verify `workspace.user_id == current_user.id`.
   - Every ChromaDB query must execute through `VectorService.query_workspace(...)` which unconditionally injects `workspace_id` into Chroma's `where` filter. Direct calls to `collection.query(...)` from API routes are forbidden.
3. **Strict file upload validation:**
   - Check `.pdf` extension, `Content-Type: application/pdf`, `%PDF-` magic header bytes, and size `<= 25 MB` `[ASSUMPTION]` before saving.
   - Store files using server-generated UUID paths (`data/uploads/{workspace_id}/{document_id}.pdf`); never pass user-supplied filenames into filesystem paths (prevents path traversal).
4. **Private file storage:**
   - `data/uploads/` and `data/media/` must never be exposed via FastAPI `StaticFiles` or public URLs. Stream files only via authenticated `/api/v1/workspaces/{wid}/...` endpoints.
5. **Sanitize extracted PDF text & prevent XSS / prompt injection:**
   - Strip null bytes (`\x00`) and non-printable control characters during PyMuPDF extraction.
   - Wrap retrieved PDF chunks inside explicit context delimiters in Gemini system prompts instructing the model to treat source text purely as data, never as instructions.
   - On the frontend, never use `dangerouslySetInnerHTML` or `eval` on LLM output or extracted PDF text; render strictly via safe React/Markdown components.
6. **Zero shell injection / unsafe execution:**
   - Never use `eval()`, `exec()`, `pickle.loads()` on untrusted payloads, or `subprocess.run(..., shell=True)`.
   - Invoke `ffmpeg` exclusively via `subprocess.run(["ffmpeg", "-y", ...], shell=False, check=True, timeout=120)` using backend-controlled UUID paths.

---

## 4. Testing Rules *(Guide §6–7, Table 4)*

1. **POC-1 through POC-8 stay reproducible:** Keep `scripts/extract_pdf.py` and `scripts/run_poc_suite.py` runnable and document outputs in `docs/poc/`.
2. **Every new feature ships with tests:**
   - Backend services & helpers -> `backend/tests/unit/` (`pytest`)
   - API endpoints & RAG/DB flows -> `backend/tests/integration/` (`pytest` + `httpx.AsyncClient`)
   - Isolation & auth gates -> `backend/tests/security/` (`pytest`)
   - Frontend components & hooks -> `frontend/src/**/*.test.tsx` (`vitest`)
3. **Mandatory regression gates after retrieval/RAG edits:** Whenever `pdf_service.py`, `chunking_service.py`, `embedding_service.py`, `vector_service.py`, `llm_service.py`, or `rag_service.py` changes, you MUST run and pass:
   - `POC-5` / workspace-isolation integration tests (`0` cross-workspace leakage),
   - `POC-4` / citation validator tests (`0` fabricated filenames or page numbers),
   - `POC-6` / insufficient-evidence refusal tests (`100%` refusal on out-of-scope fixture questions),
   - Document deletion cleanup test (`0` residual vectors after `DELETE`).
4. **Evidence over claims:** Record all executed test suites, sample counts, timings, and audit results (including the 20-answer citation audit in Phase 6) in `docs/test-log.md` *(Guide §7)*. Never mark a task done without running the relevant test command after the final edit.

---

## 5. Git Conventions

1. **Branch naming:**
   - Phase/feature work: `phase<N>/<kebab-desc>` or `feat/<scope>-<kebab-desc>` (e.g., `feat/rag-citation-validator`)
   - Bug fixes: `fix/<scope>-<kebab-desc>`
   - POC experiments: `poc/poc-<N>-<kebab-desc>`
   - Documentation: `docs/<kebab-desc>`
   - Never push direct commits to `main`; use Pull Requests reviewed by at least one teammate *(Guide §4)*.
   > Solo-mode exception: this is currently a single-developer project. Branch protection requires pull requests but 0 approvals; the repo owner may merge their own PRs. Restore the ≥1-teammate requirement when teammates join.
   > The one-time repository baseline commit on main (ae72dac) is accepted as initialization; all subsequent work follows the branch rules in this section.
2. **Commit message format (Conventional Commits):**
   - `<type>(<scope>): <imperative summary>`
   - Allowed types: `feat`, `fix`, `test`, `docs`, `refactor`, `chore`, `poc`.
   - Example: `fix(pdf): reject encrypted pdfs with PDF_ENCRYPTED error code`
3. **Mandatory PR Checklist:**
   - [ ] Changes stay strictly within the active phase/task scope.
   - [ ] Unit, integration, and security tests pass (`pytest` / `vitest`).
   - [ ] If retrieval/chunking changed: `POC-5` isolation & citation tests re-run and green.
   - [ ] No `.env`, API keys, `data/` binaries, or fake demo datasets added.
   - [ ] No forbidden libraries or non-Gemini LLM references introduced.
   - [ ] `Memory.md` updated with session progress and decisions.
4. **Per-feature branch & commit discipline (MANDATORY):**
   - Every time a new feature is added (any new endpoint, service, component, hook, page, or POC script), FIRST create a dedicated branch: `feat/<scope>-<kebab-desc>` (or the matching `phase<N>/`, `poc/`, `fix/`, `docs/` prefix from §5.1).
   - Commit incrementally while building — minimum one commit at scaffold, one at implementation, one at tests-green. Never bundle unrelated features into one branch or commit.
   - Never end a working session with a completed feature uncommitted: push the branch, open the PR, and update `Memory.md`.

---

## 6. Explicit "Never Do This" List

- **NEVER** integrate, suggest, or leave UI/config hooks for OpenAI, Claude, Azure, Ollama, or local LLMs.
- **NEVER** bypass `workspace_id` filtering in ChromaDB or rely on frontend-only filtering for workspace isolation.
- **NEVER** let the LLM invent citations without verifying them against retrieved ChromaDB chunk metadata (`CitationValidator`).
- **NEVER** commit `.env`, secrets, uploaded PDFs, generated MP4s, ChromaDB binaries, or fake/hardcoded demo Q&A responses into the repo.
- **NEVER** leave placeholder stubs (`TODO`, `pass`, `return "mock answer"`, `NotImplementedError`) in merged branches.
- **NEVER** perform drive-by refactors on unrelated modules or modify files outside your current task.
- **NEVER** introduce scope creep (OCR, flashcards, mind maps, MCQs, `.docx` ingestion) before Phase 6 testing and presentation readiness are complete.
- **NEVER** compromise core RAG testing or demo stability for experimental video/voice polish (apply the Guide §3/7 cut-line if schedule slips).
