# CampusDocs — Product Requirements Document (PRD)

> **Project Title:** CampusDocs: A Multi-Document Retrieval-Augmented Generation (RAG)-Based Academic Knowledge Assistant with Voice Interaction and AI-Generated Explainer Content  
> **Document Status:** Baseline Planning Specification (Pre-Implementation)  
> **Reference Product:** Google NotebookLM / Gemini Notebook (`[REA-1]`, `[REA-2]`, `[REA-3]`)  
> **Related Documents:** [Architecture.md](./Architecture.md) · [Rules.md](./Rules.md) · [Phases.md](./Phases.md) · [Design.md](./Design.md)

---

## 1. Problem Statement

Every semester, university students manage a fragmented collection of academic PDFs—course syllabi, unit lecture notes, previous-year question banks, lab manuals, and university regulations—spread across dozens of separate files *(Report §5.1)*. Searching across these files manually to locate a specific definition, revise a single module, or synthesize an exam topic is slow and error-prone *(Report §5.1)*.

General-purpose AI chatbots fail this academic workflow in three critical ways *(Report §5.1)*:
1. **Ungrounded parametric answers:** They reply from general training weights rather than the student's actual syllabus or prescribed textbook, introducing out-of-syllabus or factually mismatched content.
2. **Lack of source traceability:** They rarely identify which uploaded file or exact page number supports a claim, preventing students from verifying answers before exams.
3. **Cross-subject contamination:** Without strict subject workspace boundaries, multi-course study sessions leak terminology and rules across unrelated subjects *(Report §5.2)*.

**CampusDocs** solves this by replicating NotebookLM's source-grounded, workspace-scoped knowledge assistant paradigm for academic PDFs—pairing a split PDF-viewer and grounded chat interface (`CampusDocUIdemo3.webp`) with strict backend workspace isolation, deterministic page-level citations, voice interaction, per-answer Audio Overviews, and source-grounded FFmpeg explainer videos *(Report §5.2–5.4; Guide §1)*.

---

## 2. Target Users and Personas

### 2.1 Primary Persona: Undergraduate Engineering Student ("Ananya")
- **Context:** Fourth-year B.Tech student juggling 5–6 technical subjects (e.g., *Computer Networks*, *DBMS*, *Operating Systems*, *Digital Electronics*, *Engineering Mathematics*) with 10–40 PDFs per course *(Report §5.2)*.
- **Needs:** Separate subject workspaces that never mix notes; instant Q&A grounded strictly in uploaded PDFs; clickable page citations to jump straight to the source paragraph in a PDF viewer (`CampusDocUIdemo3.webp`); hands-free voice questions and concise spoken Audio Overviews during commute/revision; short topic explainer videos for tough concepts *(Report §5.2–5.4)*.
- **Hardware & Budget Reality:** Runs or demos on a standard student laptop (8–16 GB RAM, CPU-only or integrated GPU) and relies exclusively on the **Gemini API free tier** `[ASSUMPTION]`.

### 2.2 Secondary Persona: Faculty Mentor / Project Evaluator ("Prof. Nair")
- **Context:** Department of Electronics and Communication Engineering mentor evaluating CampusDocs during the preliminary and final project demonstrations *(Report Cover, §6)*.
- **Needs:** Verifiable proof of source grounding (clicking citations matches real PDF pages), explicit refusal on out-of-scope questions (`POC-6`), zero cross-workspace leakage (`POC-5`), clean security hygiene (no exposed keys, private uploads), and reproducible test evidence (`Guide §7 Table 4`).

### 2.3 Tertiary Persona: Study-Group Peer ("Rohan")
- **Context:** Classmate reviewing shared revision material or joining a live demonstration session.
- **Needs:** Clear empty/error states when uploading scanned or password-protected PDFs (`[REA-1]`), responsive text fallback when microphone permissions or browser speech APIs are unavailable (`Guide §6 POC-7, §8 Table 5`).

---

## 3. Goals and Explicit Non-Goals

### 3.1 Product & Engineering Goals
1. **Strict Source Grounding (`G-1`):** Treat uploaded workspace PDFs as the sole source of truth; refuse to fabricate answers when retrieved context has insufficient evidence *(Report §5.3; Guide §1, POC-6)*.
2. **Backend-Enforced Workspace Isolation (`G-2`):** Enforce strict per-subject isolation of PDFs, vector embeddings, and conversation history on the backend API and vector query layer—never in UI filters alone *(Report §5.2; Guide §5, POC-5)*.
3. **Deterministic Page-Level Citations (`G-3`):** Preserve original PDF page numbers during extraction and attach document names and page numbers from chunk metadata so clicking any citation opens the exact page in the PDF viewer *(Report §5.3; Guide §5, POC-1, POC-4; `[REA-2]`)*.
4. **MVP-First Delivery (`G-4`):** Complete, integrate, and verify the core RAG MVP (`Phases 1–4`, `W1–W6`) before attempting voice, audio, or explainer video features (`Phase 5`, `W7–W8`) *(Report §5.4, §5.6; Guide §1–3)*.
5. **NotebookLM-Aligned UX over Mockup Layout (`G-5`):** Implement the split navigation + PDF viewer + chat layout of `CampusDocUIdemo3.webp` and the document grid/list management views of `CampusDocUIdemo1.webp` and `CampusDocUIdemo2.webp`, enriched with NotebookLM's per-source selection scoping (`[REA-1]`), hover/jump citations (`[REA-2]`), and Audio Overview controls (`[REA-3]`).
6. **Strict Gemini Free-Tier Compliance (`G-6`):** Use **Gemini API exclusively** as the LLM provider on its free tier, with server-side key protection, request throttling, token budgeting, caching, and graceful `429` handling *(User Prompt; Guide §5, §8 Table 5)*.

### 3.2 Explicit Non-Goals (Out of Scope for MVP)
- **No model training or fine-tuning:** CampusDocs is an application-engineering RAG system, not a custom foundation model training project *(Report §5.3)*.
- **No non-Gemini LLM providers:** Zero OpenAI (`GPT-3.5`/`GPT-4`), Azure OpenAI, Anthropic Claude, Ollama, or local LLMs—including in UI model selectors (replacing the third-party model pills shown in `CampusDocUIdemo3.webp`) *(User Prompt)*.
- **No unrestricted chatbot behaviour:** Off-topic general knowledge questions unsupported by workspace PDFs must be declined explicitly *(Guide §1, POC-6)*.
- **No unrestricted text-to-video generation:** Explainer videos are strictly slide-and-narration assemblies built with Python + FFmpeg from retrieved passages *(Report §5.4; Guide §6 POC-8)*.
- **No OCR for scanned image-only PDFs in MVP:** Image-only PDFs must be detected and rejected/warned cleanly; OCR is deferred to v2 *(Guide §1, §8 Table 5; `[REA-1]`)*.
- **No Level 3 study artifacts in MVP:** MCQ generators, flashcards, mind maps, and multilingual answering are explicitly deferred to v2 unless core work finishes ahead of schedule *(Guide §1)*.
- **No billing/credit purchase system:** The paid credit badge in `CampusDocUIdemo3.webp` is excluded; Gemini free-tier usage telemetry replaces it *(User Prompt; `[ASSUMPTION]`)*.

---

## 4. MVP vs. v2 Feature Scope

| ID | Feature | Scope | Primary Source Trace | Target Phase |
| :--- | :--- | :--- | :--- | :--- |
| `F-01` | User registration, login, logout (JWT / session auth) | **MVP** | Report Table 2; Guide §2, W2 | Phase 2 |
| `F-02` | Subject-specific Workspace CRUD + backend isolation | **MVP** | Report §5.2; Guide §2, POC-5 | Phase 2 |
| `F-03` | Multi-PDF upload, magic-byte/type/size validation, private storage | **MVP** | Report §5.3; Guide §5, W3; `[REA-1]` | Phase 2 |
| `F-04` | Page-preserving PyMuPDF extraction, text cleaning, quality warning | **MVP** | Report §5.3; Guide §6 POC-1, §8 | Phase 2 |
| `F-05` | Document deletion with PostgreSQL, disk, and ChromaDB vector cleanup | **MVP** | Guide §2, §5, W3 | Phase 2 |
| `F-06` | Per-source active selection toggles (`Select all` / per-PDF checkboxes) | **MVP** | `[REA-1]` (NotebookLM Sources UX) | Phase 4 |
| `F-07` | Document Manager Grid/List view, search, filters, status badges | **MVP** | `CampusDocUIdemo1.webp`, `CampusDocUIdemo2.webp`, `[REA-1]` | Phase 4 |
| `F-08` | Deterministic chunking (`900` chars, `120` overlap) + metadata tagging | **MVP** | Report §5.3; Guide POC-2, §9 | Phase 3 |
| `F-09` | Sentence Transformers embeddings (`all-MiniLM-L6-v2`) + ChromaDB indexing | **MVP** | Report Table 2; Guide POC-2, POC-3 | Phase 3 |
| `F-10` | Workspace-scoped multi-document RAG retrieval (`top_k=5`) | **MVP** | Report §5.3; Guide POC-3, POC-5 | Phase 3 |
| `F-11` | Strictly Gemini free-tier grounded answer generation + rate-limit handler | **MVP** | User Prompt; Report §5.3; Guide POC-4 | Phase 3 |
| `F-12` | Post-generation citation validation + insufficient-evidence refusal | **MVP** | Guide §5, POC-4, POC-6 | Phase 3 |
| `F-13` | Split PDF Viewer + Chat UI (`CampusDocUIdemo3.webp`) with clickable `[n]` citations | **MVP** | `CampusDocUIdemo3.webp`; `[REA-2]` | Phase 4 |
| `F-14` | PDF Viewer text-selection quick actions (`Explain`, `Summarise`, `Key Points`) | **MVP** | `CampusDocUIdemo3.webp` | Phase 4 |
| `F-15` | Multi-conversation history per workspace (create, switch, search, delete) | **MVP** | Report §5.2; `CampusDocUIdemo3.webp`; Guide W6 | Phase 4 |
| `F-16` | Live voice interaction (Browser STT question -> RAG -> spoken + text answer, interruptible) | **MVP (Adv.)** | Report §5.4; Guide W7, §8 | Phase 5 |
| `F-17` | Per-answer Audio Overview (TTS concise summary, play/pause/replay/stop) | **MVP (Adv.)** | Report §5.4; Guide POC-7; `[REA-3]` | Phase 5 |
| `F-18` | Source-grounded Explainer Video prototype (storyboard + slides + narration + FFmpeg MP4) | **MVP (Adv., Cut-line guarded)** | Report §5.4; Guide POC-8, §3/7 cut-line | Phase 5 |
| `F-19` | Scanned PDF OCR ingestion pipeline (Tesseract / PDF image OCR) | **v2** | Guide §1, §8 Table 5; `[REA-1]` | Post-MVP |
| `F-20` | Level 3 Study Studio tools (MCQs, flashcards, mind maps, briefing docs) | **v2** | Guide §1; `[REA-3]` | Post-MVP |
| `F-21` | Non-PDF source ingestion (`.docx`, `.txt`, `.md`, web URLs) | **v2** | `[REA-1]` (NotebookLM source formats) | Post-MVP |
| `F-22` | Multilingual Q&A and downloadable two-host conversational Audio Overviews | **v2** | Guide §1; `[REA-3]` | Post-MVP |

---

## 5. Per-Feature Acceptance Criteria

### 5.1 Authentication & Workspace Management (`F-01`, `F-02`)
- **AC-1.1:** Users can register with email, full name, and password, log in to receive a valid JWT or HTTP-only session token, and log out; unauthenticated calls to any workspace/document/chat/media endpoint return HTTP `401` *(Guide Table 4)*.
- **AC-1.2:** Users can create, list, rename, and delete subject workspaces; deleting a workspace cascades to its PostgreSQL records, private PDF/media files, and ChromaDB chunks.
- **AC-1.3:** Every backend retrieval, document, and conversation endpoint verifies `workspace.user_id == current_user.id` and forces `where={"workspace_id": workspace_id}` in ChromaDB; querying Workspace A never returns chunks from Workspace B (`0` cross-workspace leaks in `POC-5` and direct API bypass tests) *(Report §5.2; Guide POC-5, Table 4)*.

### 5.2 PDF Upload, Validation, Extraction & Cleanup (`F-03`, `F-04`, `F-05`, `F-06`, `F-07`)
- **AC-2.1:** Upload rejects non-PDF MIME types, files missing `%PDF-` header bytes, files exceeding **25 MB** `[ASSUMPTION]`, or workspaces exceeding **50 documents** (`[REA-1]` free-tier benchmark) with structured `4xx` JSON errors before writing permanent records *(Guide §5, W3)*.
- **AC-2.2:** PyMuPDF extracts text page-by-page preserving 1-based `page_number` matching the PDF (`POC-1`: page counts match source files, `>= 95%` of text-based PDF pages yield non-empty cleaned text, zero page reordering) *(Guide POC-1, Table 4)*.
- **AC-2.3:** Encrypted PDFs (`PDF_ENCRYPTED`), zero-page/empty PDFs (`PDF_EMPTY`), and image-only scanned PDFs (`PDF_SCANNED_NO_TEXT`) are detected cleanly and surfaced to the student with clear remediation guidance; low-yield extractions (`< 50` usable chars/page across >30% of pages) surface `low_quality_warning` (`[REA-1]`, Guide §8 Table 5).
- **AC-2.4:** Document status updates visibly across `pending` -> `extracting` -> `indexing` -> `ready` / `failed` in both the Documents Manager (`CampusDocUIdemo1/2`) and the active workspace source indicator (`[REA-1]`).
- **AC-2.5:** Deleting a document removes its PostgreSQL row, private PDF file on disk, and all matching vectors in ChromaDB (`collection.delete(where={"document_id": doc_id})`), verified by confirming subsequent queries retrieve zero chunks from the deleted file *(Guide §5, Table 4)*.
- **AC-2.6:** Toggling `is_selected` checkboxes filters ChromaDB retrieval (`document_id IN selected_ids`) within the workspace and updates the live `"N sources"` counter in the composer (`[REA-1]`); querying with `0` selected sources prompts the user to select at least one source before calling Gemini.

### 5.3 RAG Retrieval, Grounding, Citations & Gemini Free-Tier Guardrails (`F-08`–`F-15`)
- **AC-3.1:** Text cleaning removes repeated page headers/footers and stray whitespace artifacts; chunking splits pages into `~900` characters (`800–1000` range) with `~120` characters (`100–150` range) overlap while preserving `workspace_id`, `document_id`, `file_name`, `page_number`, and `chunk_id` on every chunk (`POC-2`, Guide Table 4).
- **AC-3.2:** Multi-document retrieval returns `top_k = 5` relevant chunks from >=2 PDFs in the same workspace with 100% intact metadata (`POC-3`).
- **AC-3.3:** Grounded answer generation uses **Gemini API (free tier) only** with server-side key from `.env`. Every factual claim includes inline numbered citations (`[1]`, `[2]`) mapped server-side by `CitationValidator` strictly to chunks actually returned by ChromaDB (`POC-4`: zero fabricated filenames or page numbers; 20/20 audited answers accurate in `Guide Table 4`).
- **AC-3.4:** When cosine similarity / distance fails the calibrated relevance threshold or retrieved passages lack the answer, the backend returns `insufficient_evidence: true` with an explicit statement that the uploaded workspace documents do not contain enough information (`POC-6`: 100% refusal on out-of-scope test set).
- **AC-3.5:** Clicking any citation chip `[n]` highlights the chip, displays the retrieved excerpt, and jumps the center PDF Viewer (`CampusDocUIdemo3.webp`) to the cited `document_id` and `page_number` (`[REA-2]`). Hovering/focusing `[n]` shows a lightweight passage snippet tooltip (`[REA-2]`).
- **AC-3.6:** Highlighting text inside the PDF Viewer opens the floating `Explain | Summarise | Key Points` bar (`CampusDocUIdemo3.webp`); clicking an option submits a workspace-scoped prompt referencing that passage and page.
- **AC-3.7:** Gemini free-tier `429` / transient errors retry with bounded exponential backoff + jitter and, if still exhausted, return HTTP `429` / `503` with a user-readable cooldown notice—never a crash or ungrounded fallback *(Guide §5, §8)*. Identical queries against unchanged selected documents hit the server response cache rather than consuming a Gemini free-tier request `[ASSUMPTION]`.

### 5.4 Voice Interaction, Audio Overview & Explainer Video (`F-16`, `F-17`, `F-18`)
- **AC-4.1:** Browser `SpeechRecognition` captures spoken questions, displays recognized transcript text in the input bar before/as it submits to the standard RAG pipeline, and keeps text input permanently available across Chrome, Edge, and Firefox (with clean feature-detection notice where STT is unsupported) *(Report §5.4; Guide W7, Table 4, Table 5)*.
- **AC-4.2:** Browser `SpeechSynthesis` reads spoken answers and **per-answer Audio Overviews** clearly with working **Play / Pause / Replay / Stop (Interrupt)** controls (`POC-7`); starting a new voice query or clicking Stop halts speech immediately *(Report §5.4; `[REA-3]`)*.
- **AC-4.3:** Explainer Video requests retrieve workspace-grounded passages on a topic, prompt Gemini (free tier) for a 4–6 slide structured JSON storyboard + narration script, render slide images with captions (`HTML-to-image` or `PIL/matplotlib`), synthesize narration audio per slide, and assemble a **60–90 second MP4** with a final **Source Attribution slide** using Python + FFmpeg (`POC-8`). Generated video displays inline in a playable card with `duration · source count` and download link (`[REA-3]`).
- **AC-4.4 (Cut-Line Rule):** If December integration slips by more than 3 days, `F-18` gracefully degrades to narrated slides without FFmpeg MP4 assembly so core RAG testing and January presentation readiness remain protected *(Guide §3, §7)*.

---

## 6. Key User Stories

| Story ID | User Story | Acceptance Trace |
| :--- | :--- | :--- |
| `US-01` | **As a student**, I want to create separate workspaces for *Computer Networks* and *DBMS* so that exam revision questions never pull notes from the wrong subject. | `AC-1.2`, `AC-1.3`, `POC-5` |
| `US-02` | **As a student**, I want to drag-and-drop multiple lecture PDFs and see clear per-file progress or scanned/encrypted rejection reasons so I know which notes are searchable. | `AC-2.1`–`AC-2.4`, `[REA-1]` |
| `US-03` | **As a student**, I want to toggle individual PDFs on or off inside my workspace so I can ask questions against only Unit 3 notes without deleting Unit 1–2 files. | `AC-2.6`, `[REA-1]` |
| `US-04` | **As a student**, I want to delete an outdated syllabus PDF and be certain its old rules will never appear in future chat answers. | `AC-2.5` |
| `US-05` | **As a student**, I want every answer to show inline citations like `[1]` with file name and page number, and jump the center PDF viewer straight to that page when I click it. | `AC-3.3`, `AC-3.5`, `[REA-2]`, `CampusDocUIdemo3` |
| `US-06` | **As a student**, I want to select a dense paragraph in the PDF viewer and click `Explain` or `Summarise` so I get an instant grounded breakdown without retyping. | `AC-3.6`, `CampusDocUIdemo3` |
| `US-07` | **As a student**, I want CampusDocs to explicitly tell me when my uploaded PDFs do not cover a question instead of guessing from general knowledge. | `AC-3.4`, `POC-6` |
| `US-08` | **As a student**, I want to keep multiple conversation threads per workspace (e.g., *Midterm Prep*, *Module 4 Doubts*) and search past threads in the left sidebar. | `F-15`, `CampusDocUIdemo3` |
| `US-09` | **As a student**, I want to speak a question into my microphone, see the recognized text, hear the spoken answer, and interrupt playback at any time. | `AC-4.1`, `AC-4.2`, `POC-7` |
| `US-10` | **As a student**, I want to click **Audio Overview** on any complex answer to hear a concise spoken explanation with Play/Pause/Replay controls while reading the PDF. | `AC-4.2`, `POC-7`, `[REA-3]` |
| `US-11` | **As a student**, I want to generate a 60–90 second source-grounded explainer video for a hard syllabus topic with slides, narration, and a final source attribution slide. | `AC-4.3`, `POC-8`, `[REA-3]` |
| `US-12` | **As a student using the free Gemini tier**, I want clear feedback and automatic short backoff if I hit a rate limit rather than a broken page or silent failure. | `AC-3.7`, `Guide §8` |

---

## 7. Success Metrics

| Metric | Target | Measurement Source |
| :--- | :--- | :--- |
| Page-wise extraction completeness | `100%` page count match; `>= 95%` pages non-empty on text PDFs; `0` page reordering | Guide `POC-1`, Table 4 |
| Metadata integrity across chunks | `100%` of indexed chunks retain `workspace_id`, `document_id`, `file_name`, `page_number`, `chunk_id` | Guide Table 4 |
| Workspace isolation enforcement | `0` cross-workspace chunk leaks across direct API & cross-workspace test suite | Guide `POC-5`, Table 4 |
| Citation accuracy | `20 / 20` (`100%`) audited answers match real retrieved document names & page numbers | Guide `POC-4`, Table 4 |
| Out-of-scope refusal rate | `100%` explicit insufficient-evidence responses on curated out-of-scope question set | Guide `POC-6`, Table 4 |
| API security & privacy | `0` unauthenticated accesses (`401`); `0` API keys in frontend JS bundle | Guide Table 4 |
| Workspace indexing & QA latency | `<= 30s` to index ~100-page workspace; `<= 5s` typical RAG answer latency `[ASSUMPTION]` (targets finalized W6 start) | Guide Table 4 |
| Explainer video integrity | Valid 60–90s MP4 with matching slide narration & source attribution; zero unsupported claims | Guide `POC-8`, Table 4 |

---

## 8. Constraints

1. **Student Laptop Hardware:** Development and live demos run on typical student laptops (CPU-only PyMuPDF + `all-MiniLM-L6-v2` embeddings + local ChromaDB + FFmpeg). Chunk size (`~900` chars), batch embedding size, and top-k (`5`) must avoid out-of-memory errors and keep ~100-page indexing under a minute *(Guide §8 Table 5, Table 4)*.
2. **Strict Gemini Free-Tier API Budget:** Zero paid LLM API budget *(User Prompt)*. System must enforce server-side RPM/TPM throttling, prompt context capping, exponential backoff on HTTP `429`, response caching for repeated queries, and concise storyboard prompts so regular testing and live presentation demos do not exhaust daily free-tier quotas.
3. **Offline / Degraded Demo Capability:** Local PDF viewing (`GET /file`), PostgreSQL history, Sentence Transformers vector search, and Browser `SpeechSynthesis` playback must continue working cleanly even when internet connectivity drops or Gemini rate-limits trigger; the UI must clearly inform the presenter which capability requires live Gemini access (`[ASSUMPTION]`, Guide `POC-7`, Table 5).
4. **Browser Compatibility:** Voice APIs (`webkitSpeechRecognition` / `SpeechRecognition` and `speechSynthesis`) vary across Chrome, Edge, and Firefox (`Guide POC-7, §8 Table 5`). Text chat must remain 100% functional everywhere via feature detection.
5. **Academic Calendar & Team Bandwidth:** Four undergraduate engineers + mentor working across `W1–W9` (`30 Nov 2026 – 31 Jan 2027`) with possible institutional evaluation extension into Feb–Mar 2027 *(Report §6; Guide §3; User Prompt)*.

---

## 9. REA-Informed Design Notes

- **`[REA-1]` Source Panel Scoping & Failure Transparency:** NotebookLM's `Sources` panel pairs per-document checkboxes (`Select all sources` + individual toggles) with a live `"N sources"` counter in the query composer, and surfaces explicit ingestion errors for scanned/encrypted PDFs. CampusDocs adopts per-document `is_selected` scoping inside each workspace alongside explicit multi-stage upload statuses (`pending` -> `extracting` -> `indexing` -> `ready` | `low_quality_warning` | `failed`) and a **50 PDFs per workspace** cap.
- **`[REA-2]` Inline Citations + Immediate Source Passage Verification:** NotebookLM embeds clickable numbered `[1]`, `[2]` markers in answers that preview excerpts on hover and scroll the source viewer to the highlighted passage on click, backed by a visible grounding disclaimer. CampusDocs combines `[n]` chips + hover excerpt popovers with `CampusDocUIdemo3.webp`'s permanently docked center PDF Viewer so clicking `[1]` jumps straight to the cited PDF page and highlights the supporting excerpt.
- **`[REA-3]` Non-Blocking Media Playback & Provenance Metadata:** NotebookLM's `Studio` cards show `duration · source count · timestamp` alongside `Play` and `More` controls, allowing non-blocking audio playback while browsing sources. CampusDocs embeds per-answer Audio Overview mini-players and Explainer Video cards displaying `duration · cited sources` and non-blocking `Play / Pause / Replay / Interrupt` controls.

---

## 10. Open Questions

1. **Final Institutional Presentation Date (`Nov 2026 – Mar 2027` vs `Jan 31, 2027`):** Report §6 and Guide §3 target a late-January 2027 presentation (`W9` ends `31 Jan 2027`), whereas the overall academic project window extends through `March 2027`. Should `Feb–Mar 2027` be formally reserved as a post-MVP hardening/v2 sprint (e.g., adding OCR and downloadable server-rendered audio) once W9 evaluation completes?
2. **~~Exact Gemini Free-Tier Model Identifier~~ — RESOLVED (2026-12-11; runtime re-pinned 2026-12-14):** Primary `gemini-3.5-flash-lite` (`GEMINI_MODEL`); automatic fallback `gemini-3.1-flash-lite` on `429`/`503` after backoff and for auxiliary generation (`GEMINI_FALLBACK_MODEL`). *(Originally locked 2026-12-11 to the prior 2.5 Flash tier, which returned `404 NOT_FOUND` on newly issued free-tier keys during T12 live POC-4/6 — re-pinned cleanly via `.env` / `config.py` on 2026-12-13/14 and logged in `docs/poc/poc4_poc6_report.md`.)*
3. **~~Server-Side TTS Engine for Explainer Video MP4 (`POC-8`)~~ — RESOLVED (2026-12-11):** `piper` (offline, keyless, CPU) is the locked narration engine (`TTS_PROVIDER=piper`), emitting per-slide 22.05 kHz mono WAVs that FFmpeg muxes into the MP4. `edge-tts` remains an optional online quality swap via `TTS_PROVIDER`; `pyttsx3`/`gTTS` rejected. Browser `SpeechSynthesis` stays the `POC-7`/live playback path.
4. **~~Auth Transport Choice (JWT Bearer vs HTTP-only Cookie Session)~~ — RESOLVED (2026-12-11):** JWT Bearer (HS256, `PyJWT` + `passlib[bcrypt]`). `POST /auth/register|login` return `{user, access_token, refresh_token}`; access 60 min, refresh 7 days with rotation via `POST /auth/refresh`; all protected routes use `Authorization: Bearer <token>` matching the frozen `frontend/src/api/client.ts` baseline. Cookie sessions rejected (cross-origin Vercel↔backend overhead).
5. **Upload Limits Confirmation:** Are the proposed student-laptop caps—**25 MB max per PDF**, **200 pages max per PDF**, and **50 PDFs max per workspace**—acceptable to the mentor, or should large textbooks be split client-side/manually prior to upload?
6. **Insufficient-Evidence Similarity Threshold (`POC-6`):** What exact cosine distance cutoff in ChromaDB (`all-MiniLM-L6-v2`) separates weak/unrelated matches from genuine partial syllabus answers without excessive false refusals? *(Calibrated empirically in POC-3 / POC-6).*
