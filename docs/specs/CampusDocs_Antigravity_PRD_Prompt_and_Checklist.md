# CampusDocs — Antigravity PRD Prompt & Attachment Checklist

**How to use:** (1) verify the "Required" items below, (2) paste Part 1 into a new Antigravity chat, (3) attach anything from the "Optional" list you have. Per your request, no PRD was created here — this is only the prompt and the checklist. Memory.md is intentionally deferred: the prompt makes Antigravity define its template in Phases.md and create the file only when coding starts.

---

## Part 1 — The prompt (paste everything in the box)

````
You are acting as the lead product engineer for CampusDocs, our final-year engineering project. Today's job is to produce the project's planning document set — NOT to write any application code. Follow this brief exactly.

## Project snapshot
CampusDocs — "A Multi-Document Retrieval-Augmented Generation (RAG)-Based Academic Knowledge Assistant with Voice Interaction and AI-Generated Explainer Content". Students upload academic PDFs (syllabi, lecture notes, question banks, regulations) into subject-specific workspaces and ask questions; answers are grounded in the uploaded documents with citations down to file name and page number. Planned advanced features: live voice interaction (spoken question, spoken + written answer with interruptible playback), per-answer Audio Overview (TTS with play/pause/replay), and short source-grounded explainer videos (storyboard + slides + narration assembled with FFmpeg — strictly source-grounded, not unrestricted text-to-video). Team of 4 students + mentor; timeline Nov 2026 to Mar 2027. Proposed stack (from the submitted report — keep it unless a document marks an alternative): React + TypeScript + Vite, Tailwind CSS, Python + FastAPI, PyMuPDF, LangChain or a lightweight custom pipeline, Sentence Transformers embeddings, ChromaDB, Gemini API or a similar LLM API, PostgreSQL, JWT or session auth, browser speech recognition/synthesis APIs, Python + FFmpeg, Vercel (frontend) + Python backend hosting.

## Inputs to read first (all in the target folder)
1. `CampusDocs_Development_Roadmap_Guide.pdf` (also present as .docx) — the master plan: development phases, weekly schedule W1–W9, team responsibility matrix, technical architecture and data flow, proof-of-concept tests POC-1 through POC-8, testing strategy, risk register, and the recommended first coding task.
2. `CampusDocs_Project_Progress_Report.pdf` — the official submitted scope: title, feature description, proposed technology stack (Table 2), monthly plan, progress to date.
3. `campusdocs_system_architecture.png` and `campusdocs_rag_data_flow.png` — the agreed architecture and data-flow diagrams.
4. `CampusDocUIdemo1.webp`, `CampusDocUIdemo2.webp`, `CampusDocUIdemo3.webp` — UI mockups showing the intended look and feel; treat them as the design target for PRD user stories and Design.md.
If a PDF cannot be parsed directly, extract its text first (pypdf/pdftotext/pandoc are fine). While reading, build a working inventory of features, milestones, POC tests and risks — every requirement you later write must trace back to these inputs.

## REA investigations (use the REA tools / the reverse-engineer-anything skill)
Reference product: NotebookLM (web app). Before writing the documents, run three time-boxed investigations (30–45 minutes total — do not exceed this) into how its features appear to work, enough to inform our own original design, never to copy it:
- REA-1 — Source upload and processing UX: what a user sees while sources are ingested (progress states, failed-file handling, source limits, supported file types).
- REA-2 — Citation behaviour: how answers cite sources and how a citation links to the exact passage in the source viewer.
- REA-3 — Audio Overview flow: how a user generates, plays and downloads an audio overview.
Method: launch a scratch Chrome profile with --remote-debugging-port=9222 --user-data-dir=<temp dir> and use REA's website/CDP inspection to capture UI structure, states and any visible network evidence. NotebookLM sits behind a Google login; if a flow is unreachable, stop, record the limitation, and design from our mockups and publicly documented behaviour instead — do not let REA stall the task.
Rules of engagement: analysis stays local; do not copy code, assets, styles or text from the reference product; do not automate anything that violates its terms of service. Write one findings file per investigation into the rea-findings subfolder (e.g. REA-1-upload-ux.md) with sections: What we inspected / How it appears to work / Evidence / Limitations / Implications for CampusDocs. Where a finding shapes a requirement, cite it inline as [REA-1] etc. Do not use Ghidra or binary analysis unless I later provide a binary to inspect.

## Target folder
Write only into "C:\Users\User\Desktop\3skills Projects\3skill Project 1\CampusDocs\PRD and Assets" (the path contains spaces — always quote it). Create a `rea-findings` subfolder there. Do not modify the input files, and do not write outside this folder.

## Documents to produce (exact file names, English, Markdown)
1. **PRD.md** — Project Requirements Document: problem statement; target users and personas; goals and explicit non-goals; MVP vs v2 feature list (MVP = exactly what the report and the W1–W9 plan promise; v2 = stretch features); per-feature acceptance criteria; key user stories; success metrics; constraints (student laptop hardware, API budget, offline demo capability); REA-informed notes; an **Open Questions** section for anything unresolved.
2. **Architecture.md** — the main user flows step by step (upload → text extraction → chunking → embedding → indexing → RAG query → cited answer → audio overview → explainer video); mermaid architecture and sequence diagrams consistent with the two PNG diagrams; the stack table with a one-line justification per choice; proposed repository file/folder structure; data model (tables/collections with key fields); API surface (endpoint list with methods and payloads).
3. **Rules.md** — binding rules for any AI coding agent working on this repo: approved libraries (our stack) and forbidden ones (no unvetted heavy dependencies); error-handling policy (fail loudly, user-readable messages, logged error codes); security rules (secrets only in .env, never committed; validate file type and size on upload; sanitize extracted text; no eval or shell injection); testing rules (every POC test and the guide's test suites must stay green; new features ship with tests); git conventions (branch names, commit style, PR checklist); and an explicit "never do this" list (no scope creep, no drive-by refactors, no placeholder stubs left behind, no fake or seeded demo data committed, no changes outside the current task).
4. **Phases.md** — implementation phases mapped onto the roadmap guide's phases and weekly schedule W1–W9. Each phase: goal, task list, files/components touched, acceptance criteria, the POC tests it must pass, and a demo checkpoint. The first phase must start with the guide's recommended first coding task (the end-to-end RAG walking skeleton implementing POC-1 → POC-4). End the file with the **Memory.md template** — sections: Current state / Completed / In progress / Key decisions with dates / Next up / Gotchas / How to run the app — plus the instruction "Phase 1, task 0: create Memory.md from this template and update it after every working session." Do NOT create Memory.md now.
5. **Design.md** — an original visual design for CampusDocs (informed by, but not a clone of, the mockups): colour palette for light and dark themes with hex codes; typography scale; spacing, radius and shadow tokens; component inventory (upload dropzone, source list, chat panel, citation chip, PDF viewer pane, audio player, video card, workspace switcher, settings, error and empty states); low-fidelity wireframes as mermaid or ASCII; accessibility notes (contrast ratios, keyboard navigation, screen-reader labels); voice-UI states (idle / listening / thinking / speaking).

## Quality bar
- Consistency: one stack, one data model, one phase numbering, one terminology across all five documents; cross-link them.
- Traceability: every requirement cites its source — the report, the guide, a mockup, [REA-n], or an explicit [ASSUMPTION].
- No "TBD" in body text; unresolved items belong in PRD.md → Open Questions.
- All diagrams in mermaid so they render in Markdown previews.
- When finished, print: files created, key decisions taken, assumptions made, open questions, and REA findings produced. Then stop — no application code, no package installs.
````

---

## Part 2 — Checklist: what to have in place / attach before submitting

### Required

| # | Item | Status / action |
|---|------|-----------------|
| 1 | Input files in the target folder: `CampusDocs_Development_Roadmap_Guide.pdf` (+ .docx), `CampusDocs_Project_Progress_Report.pdf`, `campusdocs_system_architecture.png`, `campusdocs_rag_data_flow.png`, `CampusDocUIdemo1–3.webp` | ✅ Already visible in your screenshot — just confirm all 7 files open correctly |
| 2 | REA MCP server connected in Antigravity | Restart Antigravity first (the install log required it), then verify — e.g. the rea tools appear in the tool list, or in a fresh terminal: `rea doctor --client antigravity --provider ghidra --skill --json` → `healthy: true` |
| 3 | LLM provider + API key decision | The prompt assumes "Gemini API or similar" per the report. If you have switched (OpenAI, Azure, local Ollama) or already hold a key, say so in the chat — otherwise the agent will mark it [ASSUMPTION] |
| 4 | Reference product for REA | Prompt assumes **NotebookLM**. If you want a different app inspected, edit the "Reference product" line; for a desktop/Electron app, also give the .exe/installer path in the chat (that enables the Ghidra provider, currently unused) |
| 5 | Mockup intent | The prompt treats `CampusDocUIdemo1–3.webp` as the design target. If they are only loose inspiration, say that in the chat |

### Optional (attach or paste into the same chat if you have them — each improves fidelity)

- **NotebookLM screenshots** of the three flows (upload, citations, audio overview) — the fallback evidence where the Google login blocks REA's CDP inspection.
- **2–3 real sample academic PDFs** (a syllabus, lecture notes, a regulation document) dropped into the folder — lets the PRD set concrete upload size/type limits, scanned-PDF handling and language assumptions; the guide already calls for "suitable academic PDF documents for testing".
- **Institute branding** — college name, logo, official colours — for Design.md's palette (otherwise the agent designs a neutral academic theme).
- **Deployment confirmation** — the report proposes Vercel + Python hosting; if the real demo target is a mentor's laptop or an institute server, say so in the chat (changes Architecture.md's deployment section and the offline-demo constraint).
- **Team role changes** — anything different from the guide's responsibility matrix (affects Phases.md task ownership).
- **A Chrome scratch profile** you don't mind using for CDP inspection (`--user-data-dir=<temp dir>` in the prompt handles this automatically).

### After Antigravity finishes

1. Open `PRD.md` → review the **Open Questions** section and answer what you can before coding starts.
2. Spot-check that every requirement cites report / guide / mockup / [REA-n] / [ASSUMPTION].
3. Phase 1, task 0 (first coding session) will create `Memory.md` from the template at the end of `Phases.md` — that is by design, per your document structure.
