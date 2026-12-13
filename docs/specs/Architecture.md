# CampusDocs — Technical Architecture Specification

> **System Reference:** Consistent with `campusdocs_system_architecture.png`, `campusdocs_rag_data_flow.png`, Report Table 2, Guide §5, and `[REA-1]`–`[REA-3]`.  
> **Related Documents:** [PRD.md](./PRD.md) · [Rules.md](./Rules.md) · [Phases.md](./Phases.md) · [Design.md](./Design.md)

---

## 1. Architectural Overview & Engineering Invariants

CampusDocs follows a **modular four-layer architecture** *(Report §5.5; Guide §5; `campusdocs_system_architecture.png`)* where business rules, authentication, workspace isolation, and external API keys live strictly on the FastAPI backend:

1. **Frontend Layer:** React + TypeScript + Vite + Tailwind CSS (`CampusDocUIdemo1/2/3` layouts, Browser Speech APIs, PDF viewer, audio/video playback).
2. **Backend Layer:** Python + FastAPI owning all orchestration behind clean service interfaces (Auth, Workspaces, Upload/Validation, Extraction/Cleaning/Chunking, Embedding/Indexing, RAG Retrieval, Gemini LLM Response + Citation Validation, Chat History, Audio Overview, Explainer Video).
3. **AI & Model Services:** Sentence Transformers (`all-MiniLM-L6-v2` local embeddings), **Gemini API (free tier strictly — sole LLM provider)**, Browser `SpeechRecognition` / `SpeechSynthesis`, and server-side narration TTS + FFmpeg for MP4 assembly.
4. **Data & Storage Layer:** PostgreSQL (relational state), ChromaDB (chunk embeddings + metadata), and Private Local File Storage (`data/`).

### Mandatory Engineering Invariants *(Guide §5; `campusdocs_system_architecture.png`)*
- **Backend-Enforced Workspace Isolation:** Every document read, vector query, chat query, and media action enforces `workspace.user_id == current_user.id` and `where={"workspace_id": workspace_id}` inside backend services—never in UI filters alone.
- **Metadata-Driven Citations:** Every vector chunk stores `workspace_id`, `document_id`, `file_name`, `page_number`, and `chunk_id`. Citations are attached and validated from chunk metadata (`CitationValidator`), never trusted blindly from LLM text.
- **Zero Frontend Secrets:** `GEMINI_API_KEY`, `JWT_SECRET_KEY`, and DB credentials exist strictly in backend `.env` and are never exposed to the Vite client bundle.
- **Private Uploads by Default:** Uploaded PDFs and generated audio/video files are stored outside public static directories and streamed only via authenticated, workspace-authorized endpoints.
- **Atomic Document Deletion:** Deleting a document removes its PostgreSQL record, stored PDF file, and all associated vectors in ChromaDB (`where={"document_id": document_id}`).
- **Strict Gemini Free-Tier Guardrails:** No other LLM SDKs exist; Gemini calls flow through one `GeminiClient` wrapper implementing rate limiting, exponential backoff, token caps, and caching.

---

## 2. System Architecture Diagram

```mermaid
flowchart TB
    subgraph FE["FRONTEND LAYER — React + TypeScript + Vite + Tailwind CSS"]
        FE_AUTH["Auth UI\n(Login / Register)"]
        FE_DOCS["Workspace & Document Manager\n(Upload, Grid/List, Source Toggles)"]
        FE_PDF["Center PDF Viewer\n(Page Jump, Highlight, Explain/Summarise)"]
        FE_CHAT["Chat & Citation Panel\n(Inline [n] Chips, History)"]
        FE_VOICE["Voice & Audio Controls\n(Browser STT/TTS, Audio Overview)"]
        FE_VIDEO["Explainer Video Card\n(Storyboard Request & MP4 Player)"]
    end

    FE <-->|"REST API (JSON over HTTPS) · JWT / Session Auth"| BE

    subgraph BE["BACKEND LAYER — Python + FastAPI (Enforces Workspace Isolation)"]
        S_AUTH["Authentication Service"]
        S_WS["Workspace Management Service"]
        S_UP["PDF Upload & Validation Service"]
        S_DOC["Document Processing Service\n(PyMuPDF Extract + Clean + Chunk)"]
        S_EMB["Embedding & Indexing Service"]
        S_RET["RAG Retrieval Service\n(Strict workspace_id + selected docs)"]
        S_LLM["Gemini LLM & Citation Validator Service\n(Rate Limiter + Cache + Grounding Guard)"]
        S_CHAT["Chat History Service"]
        S_VID["Explainer Video & Narration Service"]
    end

    subgraph AI["AI & MODEL SERVICES"]
        AI_ST["Sentence Transformers\n(all-MiniLM-L6-v2, Local Embeddings)"]
        AI_GEM["Gemini API (Free Tier Only)\n(Answer + Storyboard Generation)"]
        AI_SPEECH["Browser SpeechRecognition / SpeechSynthesis\n+ Server Narration TTS (POC-8)"]
        AI_FF["Python + FFmpeg\n(Slide Render + MP4 Muxing)"]
    end

    subgraph DATA["DATA & STORAGE LAYER"]
        DB_PG[("PostgreSQL\nusers, workspaces, documents,\npages, conversations, messages,\nmedia_artifacts, api_usage_logs")]
        DB_VEC[("ChromaDB\ncampusdocs_chunks collection\n(vectors + source metadata)")]
        FS[("Private File Storage\nPDFs, Slides, Audio, MP4")]
    end

    S_AUTH --> DB_PG
    S_WS --> DB_PG
    S_UP --> FS
    S_UP --> DB_PG
    S_DOC --> DB_PG
    S_EMB --> AI_ST
    S_EMB --> DB_VEC
    S_RET --> AI_ST
    S_RET --> DB_VEC
    S_LLM --> AI_GEM
    S_LLM --> DB_PG
    S_CHAT --> DB_PG
    S_VID --> AI_GEM
    S_VID --> AI_SPEECH
    S_VID --> AI_FF
    S_VID --> FS
    S_VID --> DB_PG
```

---

## 3. Main User Flows (Step by Step)

### 3.1 Flow 1: Document Upload, Extraction, Chunking, Embedding & Indexing *(Phase 1–2 of `campusdocs_rag_data_flow.png`)*
1. **Upload Trigger (`[REA-1]`):** Student selects a subject workspace and uploads one or more `.pdf` files via the Document Manager or workspace dropzone (`POST /api/v1/workspaces/{workspace_id}/documents`).
2. **Upload Validation:** Backend checks authentication + workspace ownership, verifies workspace document count `< 50` `[ASSUMPTION]`, validates `.pdf` extension, `application/pdf` MIME type, `%PDF-` magic header bytes, and size `<= 25 MB` `[ASSUMPTION]`, computes SHA-256 hash, stores file privately under `data/uploads/{workspace_id}/{document_id}.pdf`, and inserts a `documents` row with `status="pending"`.
3. **Page-Wise Extraction (`PyMuPDF`):** Background task transitions `status="extracting"`, opens the PDF with `fitz` (PyMuPDF), checks `doc.is_encrypted` (rejecting encrypted PDFs with `PDF_ENCRYPTED`), verifies `page_count > 0` (`PDF_EMPTY`), and extracts text per 1-based `page_number`.
4. **Scanned PDF & Quality Check:** If total extracted characters across pages indicate an image-only scan (e.g., `< 30` chars average per page across all pages), document transitions to `status="failed"` (`PDF_SCANNED_NO_TEXT`). If >30% of pages have sparse text (`< 50` chars), document is flagged `low_quality_warning` (`Guide §8 Table 5`).
5. **Text Cleaning & Persistence:** Cleaning helper strips repeated header/footer lines, normalizes hyphenated line breaks and excess whitespace, and persists `document_pages` rows so page excerpts are always retrievable cleanly.
6. **Metadata-Preserving Chunking:** Each cleaned page is split into overlapping chunks (`chunk_size = 900` chars, `chunk_overlap = 120` chars, calibrated in `POC-2`). Each chunk receives deterministic `chunk_id` (`{document_id}_p{page}_c{idx}`) and metadata `{workspace_id, document_id, file_name, page_number, chunk_id, chunk_index, char_start, char_end}`.
7. **Embedding & ChromaDB Indexing:** Status moves to `indexing`. Sentence Transformers (`all-MiniLM-L6-v2`) encodes chunks in batches (`batch_size = 32`); vectors + chunk text + metadata are upserted into ChromaDB `campusdocs_chunks`. Status updates to `ready` (`is_selected=true`).

### 3.2 Flow 2: RAG Query, Grounded Gemini Answering & Citation Verification *(Phase 3–4 of `campusdocs_rag_data_flow.png`)*
1. **Question Input (`Text` or `Voice`):** Student types a query, selects text in the PDF viewer (`Explain` / `Summarise` / `Key Points`), or speaks via Browser `SpeechRecognition`. UI sends `POST /api/v1/workspaces/{workspace_id}/conversations/{conversation_id}/query` with optional `selected_text` context.
2. **Backend Workspace & Source Scoping:** Backend validates ownership of `workspace_id` and `conversation_id`, queries PostgreSQL for `documents` in that workspace where `status IN ('ready', 'low_quality_warning') AND is_selected = true` (`[REA-1]`). If zero sources are selected, returns HTTP `400` (`NO_ACTIVE_SOURCES`).
3. **Response Cache Lookup:** Backend hashes `(workspace_id, sorted_selected_doc_hashes, normalized_query)` to check if an identical grounded answer is already cached in recent `messages`—returning immediately without consuming Gemini free-tier quota `[ASSUMPTION]`.
4. **Workspace-Scoped Vector Retrieval (`POC-3`, `POC-5`):** Query text is embedded via `all-MiniLM-L6-v2` and queried against ChromaDB with **mandatory backend filter**:
   - `where={"$and": [{"workspace_id": workspace_id}, {"document_id": {"$in": active_doc_ids}}]}`
   - `n_results=5` (`top_k = 5`).
5. **Insufficient-Evidence Pre-Check (`POC-6`):** If zero chunks return or the best similarity score falls below the calibrated `MIN_SIMILARITY_THRESHOLD`, backend bypasses Gemini (saving free-tier quota!) and returns an explicit `insufficient_evidence: true` response citing no sources.
6. **Grounded Prompt Assembly & Gemini Free-Tier Call (`POC-4`):** Backend formats the top-5 chunks as numbered context blocks `[1] (file_name, p. N): <chunk_text>` within a strict token cap (`<= 3,000` context tokens) + last 4 conversation turns. Calls `GeminiClient.generate_grounded_answer()` under rate-limit control (`RPM/TPM` limiter + `429` exponential backoff).
7. **Post-Generation Citation Validation (`Guide §5`):** `CitationValidator` parses `[n]` markers from Gemini's output, verifies every cited index `n` maps to an actual retrieved chunk `1..k`, strips/flags any invalid marker, and builds the canonical `citations` payload (`[{index, document_id, file_name, page_number, chunk_id, excerpt, similarity}]`) straight from ChromaDB metadata. If Gemini itself signals insufficient context, `insufficient_evidence` is set to `true` and `citations` cleared.
8. **Persistence & Interactive Verification (`[REA-2]`):** User message and assistant message (with `citations_json`) are stored in PostgreSQL and logged in `api_usage_logs`. Clicking `[1]` in the UI opens `document_id` at `page_number` in the PDF viewer (`GET /documents/{document_id}/file`).

### 3.3 Flow 3: Ingestion & RAG Query Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant UI as React + PDF Viewer
    participant API as FastAPI Backend
    participant PyM as PyMuPDF + Chunker
    participant ST as Sentence Transformers
    participant Chroma as ChromaDB
    participant PG as PostgreSQL
    participant Gem as Gemini API (Free Tier)

    rect rgb(245, 248, 252)
        Note over Student,PG: Flow 1 — Document Ingestion
        Student->>UI: Upload PDF(s) in Workspace W
        UI->>API: POST /workspaces/{W}/documents
        API->>API: Validate JWT, count<50, PDF magic bytes, size<=25MB
        API->>PG: Insert document (status=pending)
        API-->>UI: 202 Accepted (document_id, status=pending)
        API->>PyM: Extract pages & clean text (status=extracting)
        alt Encrypted or Scanned/Empty
            PyM-->>API: Raise PDF_ENCRYPTED / PDF_SCANNED_NO_TEXT
            API->>PG: Update status=failed + error_code
        else Text Extracted
            PyM-->>API: Cleaned pages + 900-char chunks w/ metadata
            API->>ST: Embed chunk batch (all-MiniLM-L6-v2)
            ST-->>API: 384-d vectors
            API->>Chroma: Upsert vectors + {workspace_id, document_id, file_name, page_number, chunk_id}
            API->>PG: Save document_pages & set status=ready
        end
        UI->>API: Poll /GET documents status -> shows Ready badge
    end

    rect rgb(248, 252, 246)
        Note over Student,Gem: Flow 2 — Grounded RAG Query & Citation Verification
        Student->>UI: Submit question (text or STT transcript)
        UI->>API: POST /workspaces/{W}/conversations/{C}/query
        API->>PG: Verify workspace ownership & active is_selected docs
        API->>ST: Embed query
        API->>Chroma: query(where={workspace_id: W, document_id: {$in: active}}, top_k=5)
        Chroma-->>API: Top-5 chunks + metadata + scores
        alt Best score < threshold
            API->>PG: Store refusal message (insufficient_evidence=true)
            API-->>UI: Explicit "Not covered in uploaded documents" response
        else Sufficient Evidence
            API->>Gem: Rate-limited generateContent(grounded prompt + [1..5] chunks)
            Gem-->>API: Answer text w/ [1], [2] markers
            API->>API: CitationValidator verifies [n] -> chunk metadata
            API->>PG: Store user/assistant messages + api_usage_logs
            API-->>UI: Answer + canonical citations[]
            Student->>UI: Click citation [1]
            UI->>UI: Jump PDF Viewer to document_id + page_number & highlight excerpt
        end
    end
```

### 3.4 Flow 4: Audio Overview & Explainer Video Flows *(Phase 5 — `campusdocs_rag_data_flow.png` Phase 4)*

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant UI as React UI (Chat / Studio)
    participant Speech as Browser Speech APIs
    participant API as FastAPI Backend
    participant Chroma as ChromaDB
    participant Gem as Gemini API (Free Tier)
    participant Vid as Slide Renderer + TTS + FFmpeg

    rect rgb(252, 249, 244)
        Note over Student,Gem: Flow 3A — Live Voice & Per-Answer Audio Overview
        Student->>UI: Click Mic (Listening) & speak question
        UI->>Speech: Web SpeechRecognition -> live transcript
        Speech-->>UI: Final transcript -> POST /query
        API-->>UI: Grounded answer + citations[]
        UI->>Speech: Speak answer via SpeechSynthesis (Speaking; Stop interrupts)
        Student->>UI: Click "Audio Overview" on any answer
        UI->>API: POST /workspaces/{W}/messages/{M}/audio-overview
        API->>Gem: Summarize grounded answer into 60-90s spoken script (cached)
        Gem-->>API: Concise spoken script
        API-->>UI: Return script + metadata (play/pause/replay via SpeechSynthesis)
    end

    rect rgb(247, 245, 253)
        Note over Student,Vid: Flow 3B — Source-Grounded Explainer Video (POC-8)
        Student->>UI: Request Explainer Video for topic T
        UI->>API: POST /workspaces/{W}/explainer-videos {topic}
        API->>Chroma: Retrieve top-k workspace chunks for topic T
        API->>Gem: Generate 4-6 slide storyboard JSON strictly from chunks + citations
        Gem-->>API: Storyboard JSON (slides, bullets, captions, narration, citations)
        API->>Vid: Render 1280x720 PNG slides + attribution slide
        API->>Vid: Synthesize per-slide narration audio + assemble MP4 via FFmpeg
        Vid-->>API: Stored private MP4 (data/media/{W}/{artifact_id}.mp4)
        API-->>UI: Video artifact ready (stream / download)
    end
```

---

## 4. Technology Stack & Justifications

| Component | Chosen Technology | Source Trace | One-Line Justification |
| :--- | :--- | :--- | :--- |
| **Frontend** | React + TypeScript + Vite | Report Table 2 | Fast SPA bundling with strict type safety for split PDF/chat/media state. |
| **UI Styling** | Tailwind CSS | Report Table 2 | Rapid implementation of `CampusDocUIdemo1/2/3` design tokens and dark/light themes. |
| **PDF Viewer** | `pdfjs-dist` / `react-pdf` `[ASSUMPTION]` | `CampusDocUIdemo3` | Client-side page-accurate PDF rendering, zoom, and text-selection for quick actions. |
| **Backend API** | Python + FastAPI | Report Table 2 | High-performance async REST endpoints with automatic OpenAPI schemas and Pydantic validation. |
| **PDF Extraction** | PyMuPDF (`fitz`) | Report Table 2; POC-1 | Reliable, fast page-by-page extraction preserving exact page numbers on CPU. |
| **RAG Pipeline** | Lightweight custom Python pipeline | Report Table 2 | Transparent control over chunk metadata, `workspace_id` filters, citation checks, and Gemini budgets without LangChain bloat. |
| **Embeddings** | Sentence Transformers (`all-MiniLM-L6-v2`) | Report Table 2; POC-2 | Compact 384-d local embeddings with strong semantic accuracy on student laptops and zero API cost. |
| **Vector Database** | ChromaDB | Report Table 2; POC-3/5 | Embedded persistent vector store with native server-side metadata `where` filtering for workspace isolation. |
| **LLM Service** | **Gemini API (Free Tier Only)** via `google-genai` | User Prompt; Report Table 2 | Strictly mandated sole LLM provider; server-side SDK calls with free-tier rate-limit and backoff controls. |
| **Relational DB** | PostgreSQL (+ SQLAlchemy / Alembic) | Report Table 2 | ACID persistence for users, workspaces, document status, page text, conversations, media jobs, and quota logs. |
| **Authentication** | JWT (HS256) or HTTP-only Cookie Session | Report Table 2; Guide §2 | Stateless/session user scoping protecting all workspace, document, and media endpoints. |
| **Voice I/O** | Browser `SpeechRecognition` & `SpeechSynthesis` | Report Table 2; POC-7 | Zero-cost, low-latency browser speech input and interruptible TTS playback with offline audio output support. |
| **Video Assembly** | Python (`Pillow` slides + server TTS) + FFmpeg | Report Table 2; POC-8; Rules §1.1 | Deterministic slide-and-narration MP4 compilation grounded strictly in retrieved passages. |
| **Deployment** | Vercel (Frontend) + Python Backend Host (Render/Railway/VPS) | Report Table 2 | Clean separation between static React SPA edge hosting and stateful FastAPI/ChromaDB/FFmpeg runtime. |

> **Phase 6 Deployment Note:** Ephemeral hosts wipe local container storage on redeploy and therefore require a persistent disk/volume mounted for `data/` (uploads, media, and ChromaDB) — final hosting/volume configuration is deferred to Phase 6.

---

## 5. Gemini Free-Tier Rate-Limit & Resilience Design

Because CampusDocs strictly uses the **Gemini API free tier** *(User Prompt)*, the `GeminiClient` service (`backend/app/services/llm_service.py`) implements five mandatory controls:
1. **Sliding-Window RPM/TPM Limiter:** Tracks per-process request timestamps and estimated input tokens before dispatching `generate_content` calls so burst queries pause briefly rather than hitting hard `429` errors.
2. **Bounded Exponential Backoff with Jitter:** On Gemini HTTP `429` (`RESOURCE_EXHAUSTED`) or transient `503`, retries up to 3 times (`1s -> 2s -> 4s + jitter`, honoring `Retry-After` if provided), then returns a clean structured `GEMINI_RATE_LIMITED` (`429`) error to the UI.
3. **Strict Context Token Budgeting:** Caps prompt assembly at `top_k = 5` chunks (`<= 5,000` chars total chunk text) and at most 4 recent message turns so every request stays small and predictable.
4. **Deterministic Answer & Script Caching:** Stores normalized query hashes against active document checksums in PostgreSQL; identical follow-ups, Audio Overview replays, and repeated storyboard requests return cached outputs without spending API calls.
5. **Quota Telemetry (`api_usage_logs`):** Logs every Gemini call's model name, status code, prompt/completion tokens, and latency so the team can verify free-tier headroom during demos and show a non-intrusive quota status indicator (`GET /api/v1/usage/quota`).

---

## 6. Proposed Repository File & Folder Structure

Matches Guide §9 (`backend`, `frontend`, `docs`, `data`, `scripts`, `docs/poc`, `README.md`):

```text
CampusDocs/
├── README.md
├── .env.example
├── .gitignore
├── backend/
│   ├── requirements.txt
│   ├── alembic.ini
│   ├── alembic/
│   │   └── versions/
│   ├── app/
│   │   ├── main.py                  # FastAPI app, CORS, router registration, exception handlers
│   │   ├── core/
│   │   │   ├── config.py            # Pydantic settings loaded from .env
│   │   │   ├── security.py          # Password hashing, JWT/session dependency
│   │   │   ├── errors.py            # Structured AppError hierarchy & error codes
│   │   │   └── logging.py           # Structured JSON/request logging
│   │   ├── db/
│   │   │   ├── base.py
│   │   │   ├── session.py           # SQLAlchemy engine & session dependency
│   │   │   └── models.py            # All 8 PostgreSQL ORM tables
│   │   ├── schemas/                 # Pydantic request/response DTOs
│   │   ├── api/
│   │   │   └── v1/
│   │   │       ├── auth.py
│   │   │       ├── workspaces.py
│   │   │       ├── documents.py
│   │   │       ├── chat.py
│   │   │       ├── media.py
│   │   │       └── health.py
│   │   └── services/
│   │       ├── storage_service.py   # Private local file read/write/delete
│   │       ├── pdf_service.py       # Validation, PyMuPDF page extraction, cleaning
│   │       ├── chunking_service.py  # Overlap chunking + canonical metadata
│   │       ├── embedding_service.py # Sentence Transformers (all-MiniLM-L6-v2)
│   │       ├── vector_service.py    # ChromaDB wrapper enforcing workspace_id filter
│   │       ├── llm_service.py       # Gemini-only client + rate limiter + backoff
│   │       ├── rag_service.py       # Retrieval + insufficient-evidence + CitationValidator
│   │       ├── audio_service.py     # Per-answer Audio Overview script generation
│   │       └── video_service.py     # Storyboard + slide render + narration + FFmpeg MP4
│   └── tests/
│       ├── unit/
│       ├── integration/
│       └── security/
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.ts
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── index.css                # M3 Academic Light + Neutral Obsidian Dark tokens
│       ├── api/                     # Typed fetch client + auth + mockAdapter preview
│       ├── types/                   # Shared TS interfaces matching backend schemas
│       ├── hooks/                   # useVoiceInput, useAudioPlayer, useDocumentPolling, useTheme
│       ├── utils/                   # ragLogic.ts + ragLogic.test.ts
│       ├── components/
│       │   ├── layout/              # DarkIconRail, ConversationSidebar, TopHeaderBar
│       │   ├── dashboard/           # DashboardSettingsPopover, WorkspaceArtwork
│       │   ├── notebook/            # NotebookStudioSection, SourcesPanel, ChatPanel, StudioPanel
│       │   ├── workspaces/          # CustomizeWorkspaceModal, WorkspaceHeroBanner
│       │   ├── documents/           # UploadDropzone, DocumentGrid, DocumentTable, DocumentDetailsModal
│       │   ├── viewer/              # PdfViewerPane, SelectionQuickBar, PageControls
│       │   ├── chat/                # ChatPanel, CitationChip, ComposerBar
│       │   ├── media/               # AudioOverviewPlayer, ExplainerVideoCard, StudioDrawer
│       │   └── common/              # ErrorBanner, EmptyState, ToastContainer, SettingsModal, CreateWorkspaceModal
│       └── pages/                   # AuthPage, WorkspacesHomePage, WorkspacePage, DocumentsManagerPage
├── scripts/
│   ├── extract_pdf.py               # Guide §9 First Coding Task (POC-1..POC-4 skeleton)
│   └── run_poc_suite.py             # Reproducible runner for POC-1 through POC-8
├── data/                            # Gitignored runtime storage
│   ├── uploads/
│   ├── chroma/
│   └── media/
└── docs/
    ├── poc/                         # POC-1..POC-8 outputs & empirical tuning logs
    └── test-log.md                  # Guide §7 shared test evidence log
```

---

## 7. Data Model

### 7.1 PostgreSQL Relational Schema

| Table | Key Columns | Constraints & Notes |
| :--- | :--- | :--- |
| **`users`** | `id` (UUID PK), `email` (unique, indexed), `full_name`, `password_hash`, `created_at`, `updated_at` | Stores authenticated student/evaluator accounts. |
| **`workspaces`** | `id` (UUID PK), `user_id` (FK -> `users.id` ON DELETE CASCADE), `name`, `subject_code`, `description`, `cover_image_url` (nullable text), `use_custom_summary` (bool, default `false`), `custom_summary` (nullable text), `created_at`, `updated_at` | Subject-level isolation boundary (`user_id` indexed). Cover + pinned-summary personalisation (`Design.md §5.7`, `CustomizeWorkspaceModal`). |
| **`documents`** | `id` (UUID PK), `workspace_id` (FK -> `workspaces.id` ON DELETE CASCADE), `original_filename`, `stored_path`, `sha256_hash`, `file_size_bytes`, `page_count`, `status` (`pending`\|`extracting`\|`indexing`\|`ready`\|`low_quality_warning`\|`failed`), `error_code`, `error_message`, `is_selected` (bool, default `true`), `created_at`, `indexed_at` | Tracks lifecycle, `[REA-1]` source toggle, and private disk path. |
| **`document_pages`** | `id` (UUID PK), `document_id` (FK -> `documents.id` ON DELETE CASCADE), `page_number` (int >= 1), `raw_char_count`, `cleaned_text` (text), `quality_flag` (`ok`\|`sparse`) | Preserves 1-based page text for excerpt preview & audit; unique `(document_id, page_number)`. |
| **`conversations`** | `id` (UUID PK), `workspace_id` (FK -> `workspaces.id` ON DELETE CASCADE), `user_id` (FK -> `users.id`), `title`, `created_at`, `updated_at` | Multiple threads per workspace (`CampusDocUIdemo3`). |
| **`messages`** | `id` (UUID PK), `conversation_id` (FK -> `conversations.id` ON DELETE CASCADE), `role` (`user`\|`assistant`), `input_mode` (`text`\|`voice`), `content` (text), `query_cache_key` (indexed), `citations_json` (JSONB), `insufficient_evidence` (bool), `model_name`, `prompt_tokens`, `completion_tokens`, `created_at` | Stores grounded Q&A, validated citations, and cache keys. |
| **`media_artifacts`** | `id` (UUID PK), `workspace_id` (FK -> `workspaces.id` ON DELETE CASCADE), `message_id` (nullable FK -> `messages.id` ON DELETE SET NULL), `artifact_type` (`audio_overview`\|`explainer_video`), `topic`, `script_text` (text), `storyboard_json` (JSONB), `citations_json` (JSONB), `file_path`, `duration_seconds`, `status` (`pending`\|`generating`\|`ready`\|`failed`), `error_message`, `created_at` | Tracks Audio Overview scripts and FFmpeg MP4 video jobs. |
| **`api_usage_logs`** | `id` (UUID PK), `user_id` (FK), `workspace_id` (nullable UUID), `endpoint`, `gemini_model`, `status_code`, `prompt_tokens`, `completion_tokens`, `latency_ms`, `created_at` | Tracks Gemini free-tier usage & `429` telemetry (`Guide §8`). |

### 7.2 ChromaDB Vector Collection Schema
- **Collection Name:** `campusdocs_chunks` (cosine similarity metric: `hnsw:space = "cosine"`).
- **Document String:** Cleaned chunk text (~900 chars).
- **Vector:** 384-dimensional normalized float vector from `all-MiniLM-L6-v2`.
- **Mandatory Metadata Keys per Vector:**
  - `workspace_id` (str UUID) — **required on every query `where` clause (`POC-5`)**
  - `document_id` (str UUID) — used for active source filtering (`$in`) & deletion cleanup
  - `file_name` (str) — original PDF filename for citation attribution
  - `page_number` (int) — 1-based original PDF page number (`POC-1`)
  - `chunk_id` (str) — deterministic `{document_id}_p{page_number}_c{chunk_index}`
  - `chunk_index` (int) — zero-based index within the page
  - `char_start` (int), `char_end` (int) — character span within cleaned page text

### 7.3 Private File Storage Layout
```text
data/
├── uploads/{workspace_id}/{document_id}.pdf
└── media/{workspace_id}/
    ├── cover_{uuid}.png|.jpg|.webp          # private workspace covers (POST /cover)
    └── {artifact_id}/
        ├── slides/slide_01.png ... slide_06.png
        ├── audio/slide_01.wav ... slide_06.wav   # per-slide server-TTS narration (POC-8, piper)
        └── explainer.mp4
```

---

## 8. REST API Surface (`/api/v1`)

All non-auth endpoints require a valid authenticated user (`Authorization: Bearer <jwt>`) and verify `workspace.user_id == current_user.id` before touching data *(OQ#4 resolved to JWT Bearer HS256)*. Browser-linked streaming endpoints (`GET …/documents/{did}/file`, `GET …/media?asset=cover`, `GET …/media/{aid}/download`) also accept `?access_token=<jwt>` query auth.

| Method & Path | Purpose | Request Payload | Response Payload (Success) |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/auth/register` | Create user account | `{email, full_name, password}` | `201`: `{user, access_token, refresh_token}` |
| `POST /api/v1/auth/login` | Authenticate user | `{email, password}` | `200`: `{user, access_token, refresh_token}` |
| `POST /api/v1/auth/refresh` | Rotate refresh token (`OQ#4`) | `{refresh_token}` | `200`: `{user, access_token, refresh_token}` |
| `POST /api/v1/auth/logout` | End session / revoke token | `{}` | `204 No Content` |
| `GET /api/v1/auth/me` | Current user profile | — | `200`: `{id, email, full_name, department?, semester?, created_at}` |
| `GET /api/v1/workspaces` | List user's workspaces | — | `200`: `[{id, user_id, name, subject_code, description, doc_count, max_docs, icon?, is_featured?, is_archived?, publisher?, cover_variant?, linked_workspace_id?, cover_image_url?, use_custom_summary?, custom_summary?, created_at, updated_at}]` |
| `POST /api/v1/workspaces` | Create subject workspace | `{name, subject_code, description?, icon?}` | `201`: `Workspace` |
| `PATCH /api/v1/workspaces/{wid}` | Rename / update workspace / customization fields | `{name?, subject_code?, description?, icon?, is_featured?, is_archived?, publisher?, cover_variant?, linked_workspace_id?, cover_image_url?, use_custom_summary?, custom_summary?}` | `200`: updated `Workspace` |
| `DELETE /api/v1/workspaces/{wid}` | Delete workspace + files + vectors | — | `204 No Content` |
| `POST /api/v1/workspaces/{wid}/cover` | Upload/replace private workspace cover image (`Design.md §5.7`) | `multipart/form-data` (`file`: PNG/JPG/WebP, `<= 5 MB`, magic-byte validated) | `200`: `{cover_image_url}` |
| `GET /api/v1/workspaces/{wid}/media` | List workspace media artifacts OR stream cover/artifact | Query: none (`MediaArtifact[]`) · `?asset=cover` (cover image stream) · `?artifact_id={aid}` (artifact stream); accepts Bearer or `?access_token=` | `200` default: `MediaArtifact[]` (matches `client.ts:getMediaArtifacts`) · binary stream (`image/*` / `video/mp4`) when `asset` or `artifact_id` query is set |
| `GET /api/v1/workspaces/{wid}/documents` | List PDFs & ingestion status | Query: `?q=&status=` | `200`: `[{id, workspace_id, original_filename, file_size_bytes, page_count, status, indexing_progress?, is_selected, error_code, error_message, chunk_count, created_at, indexed_at}]` |
| `POST /api/v1/workspaces/{wid}/documents` | Upload 1+ PDFs & trigger indexing | `multipart/form-data` (`files`) | `202`: `{uploaded: [...], rejected: [{filename, error_code, error_message}]}` |
| `PATCH /api/v1/workspaces/{wid}/documents/{did}` | Toggle active source inclusion `[REA-1]` | `{is_selected: bool}` | `200`: updated `DocumentItem` |
| `GET /api/v1/workspaces/{wid}/documents/{did}/file` | Authenticated PDF stream for viewer (`Bearer` or `?access_token=`) | — | `200`: `application/pdf` stream |
| `GET /api/v1/workspaces/{wid}/documents/{did}/pages/{page}` | Fetch cleaned page text & flag | — | `200`: `{document_id, file_name, page_number, total_pages, section_title, course_header, quality_flag, cleaned_text, paragraphs}` |
| `DELETE /api/v1/workspaces/{wid}/documents/{did}` | Delete PDF from DB, disk & ChromaDB | — | `204 No Content` |
| `GET /api/v1/workspaces/{wid}/conversations` | List workspace conversations | Query: `?q=` | `200`: `[{id, workspace_id, title, created_at, updated_at}]` |
| `POST /api/v1/workspaces/{wid}/conversations` | Create conversation | `{title?}` | `201`: `{id, workspace_id, title, created_at, updated_at}` |
| `GET /api/v1/workspaces/{wid}/conversations/{cid}/messages` | Get conversation messages | — | `200`: `[Message]` |
| `POST /api/v1/workspaces/{wid}/conversations/{cid}/query` | Execute workspace-scoped RAG query | `{question, input_mode: "text"\|"voice", selected_context?: {document_id, file_name, page_number, excerpt, action?}}` | `200`: `{user_message: Message, assistant_message: Message, cached: bool}` where `Message` matches `frontend/src/types/api.ts` |
| `DELETE /api/v1/workspaces/{wid}/conversations/{cid}` | Delete conversation | — | `204 No Content` |
| `POST /api/v1/workspaces/{wid}/messages/{mid}/audio-overview` | Generate/fetch per-answer Audio Overview script | `{}` | `200`: `{artifact_id, message_id, script_text, duration_estimate_sec, source_count, cached, created_at}` |
| `POST /api/v1/workspaces/{wid}/explainer-videos` | Trigger FFmpeg explainer video job (grounded to a message's validated citations) | `{topic, message_id?}` | `202`: `MediaArtifact` (`{id, workspace_id, message_id, artifact_type, topic, status, pipeline_step, duration_seconds, citations, storyboard, download_url, error_message, created_at}`) |
| `GET /api/v1/workspaces/{wid}/media/{aid}` | Poll media job status & metadata | — | `200`: `MediaArtifact` |
| `GET /api/v1/workspaces/{wid}/media/{aid}/download` | Stream/download MP4 artifact | — | `200`: `video/mp4` (`Range` supported) |
| `GET /api/v1/health` | Service readiness (PG, Chroma, FFmpeg) | — | `200`: `{status, db, chroma, ffmpeg, gemini_configured, mode}` |
| `GET /api/v1/usage/quota` | Free-tier Gemini usage snapshot | — | `200`: `{model, tier, rpm_used, rpm_limit, rpd_used, rpd_limit, tpm_used, tpm_limit, cache_hit_rate, last_429_at}` |

> **Frontend Contract Sync (Audited against `frontend/src/api/client.ts` & `frontend/src/types/api.ts`):**
> (a) `POST /conversations/{cid}/query` returns the exact `QueryResponse` envelope `{user_message, assistant_message, cached}` mirroring the TS `Message` interface (`id`, `conversation_id`, `role`, `input_mode`, `content`, `citations`, `insufficient_evidence`, `cached`, `created_at`).
> (b) `POST /explainer-videos` accepts `{topic, message_id?}` (not `conversation_id`) and returns a `MediaArtifact` (`id`, `pipeline_step`, `storyboard`, etc.).
> (c) `GET /workspaces/{wid}/media` with no `?asset` parameter returns `MediaArtifact[]` directly (per `client.ts:getMediaArtifacts`); passing `?asset=cover` streams the private cover image (`cover_image_url = "/api/v1/workspaces/{wid}/media?asset=cover"`). Streaming routes (`GET …/documents/{did}/file`, `GET …/media?asset=cover`, `GET …/media/{aid}/download`) accept `?access_token=<jwt>` in addition to `Authorization: Bearer <jwt>` so bare browser `<img>`, `<video>`, and PDF viewer URLs authenticate cleanly.
> (d) `POST /workspaces/{wid}/documents` reads the `files` multipart field name (`form.append('files', file)`).
