# REA-1: Source Upload, Management, and Ingestion UX (NotebookLM)

> **Investigation Date:** 2026-12-11
> **Target:** NotebookLM / Gemini Notebook web application (`https://notebooklm.google.com/`, `https://notebook.google/`, and public notebook `https://notebook.google.com/notebook/780a38ee-d0a6-4fb1-b255-aa03c8d67dce`)
> **Method:** Scratch Chrome profile (`--remote-debugging-port=9222`) inspected via REA CDP tools (`list_browser_targets`, `inspect_web_page`, `capture_browser_scenario`, `capture_web_screenshot`, `inspect_analysis_view`), supplemented by official NotebookLM Help documentation where authenticated flows were gated.

---

## 1. What we inspected

1. **Unauthenticated entry route (`https://notebooklm.google.com/`)** — observed the authentication gate and redirect chain (`https://notebook.google.com/login?continue=https://notebook.google.com/?from=trynow` -> `https://accounts.google.com/v3/signin/identifier`).
2. **Public product portal (`https://notebook.google/`)** — inspected DOM, accessibility tree, and featured public notebook links (`17 sources`, `46 sources`, `45 sources`, `267 sources`).
3. **Live read-only workspace (`https://notebook.google.com/notebook/780a38ee-d0a6-4fb1-b255-aa03c8d67dce`)** — inspected the left **Sources** navigation panel, source selection toggles, source count indicator in the chat bar, and responsive layout adaptation across desktop (3-panel) and narrower viewports (tabbed `Sources | Chat | Studio`).
4. **Publicly documented NotebookLM ingestion specifications** — Google NotebookLM Help Center documentation covering supported file formats, per-file size/word caps, per-notebook source limits, ingestion status indicators, and common upload failure causes (scanned PDFs, encrypted PDFs, oversized documents).

---

## 2. How it appears to work

### 2.1 Workspace & Source Panel Organisation
- **Three-panel desktop layout, tabbed compact layout:** On wide desktop viewports, NotebookLM renders **Sources** (left collapsible drawer), **Chat** (center), and **Studio** (right collapsible drawer) side by side. On narrower viewports, a segmented tab bar switches between `Sources`, `Chat`, and `Studio`.
- **Source list controls:** The `Sources` heading includes a collapse button (`Collapse source panel`), a `Sort sources` control, and a master `Select all` checkbox (`Select all sources`) above individual source items.
- **Per-source selection scoping:** Every uploaded document row exposes:
  1. A clickable title button to inspect the document.
  2. A `More` overflow menu button (rename, remove, view source details).
  3. An independent inclusion checkbox (`Select <source name>`).
- **Dynamic active-source counter:** The Chat query input bar displays the live count of currently checked sources (e.g., `17 sources`), clarifying the retrieval scope before the user submits a prompt.

### 2.2 Ingestion Flow, Limits & Error Handling (Publicly Documented + UI Structure)
- **Modal / dropzone ingestion:** Clicking `Add sources` opens an ingestion modal supporting drag-and-drop local files as well as links/copied text.
- **Supported file types (reference product):** PDF, `.txt`, `.md`, `.docx`, `.csv`, Google Docs/Slides/Sheets, web URLs, YouTube URLs, audio files, and images.
- **Documented capacity limits (reference product):** Free tier caps at **50 sources per notebook**; each individual source is capped at **200 MB** or **500,000 words** (whichever is reached first).
- **Progress states & failure handling (documented):** Sources transition asynchronously from uploading/parsing into an indexed ready state (indicated by an active checkmark/checkbox) or an error state (`Error uploading source` icon) when text extraction fails—most notably for **image-only scanned PDFs** (lacking a selectable text layer), **password-protected/encrypted PDFs**, or **oversized files**.

---

## 3. Evidence

| Evidence ID / Source | Observation |
| :--- | :--- |
| `ev_7c3e5ff8a56f85f19ff2a9be4642f002dbc4b84b98277895fe5255313affafcd` (`list_browser_targets`) | Navigating to `https://notebooklm.google.com/` redirected immediately to `https://accounts.google.com/v3/signin/identifier?continue=https://notebook.google.com/login...` (`title: "Sign in - Google Accounts"`). |
| `ev_b85966705b08b192dbaadc5d0be1d3e85cbf2bdeb5247393fbd0fb0168918da5` (`inspect_web_page`) | Confirmed 780 DOM nodes / 156 accessibility nodes on the Google Sign-In gate (`heading "Sign in"`). |
| `ev_752fcfd489212916a6c17e6cd7c14b411f1dedbdf505dfa3ee9e4c6cc682b194` & `ev_979e2eb2ab025eba54641c99cbf29caef735e0244261e30134ca7f01a5ba5e30` | Public landing page (`https://notebook.google/`) lists 4 featured public notebooks with source counts (`17 sources`, `46 sources`, `45 sources`, `267 sources`). |
| `ev_bc7ffff43ffacb8d160303260774047a6ab2e27e67e6bba795f9b75a8636a54a` (`capture_browser_scenario` on public notebook) | Captured full 3-panel accessibility tree: `heading "Sources"`, `button "Collapse source panel"`, `button "Sort sources"`, `checkbox "Select all sources" [checked]`, 17 individual source rows each with `button "<title>"`, `button "More" [disabled]`, and `checkbox "Select <title>" [checked]`; Chat bar displays `textbox "Query box"` + `"17 sources"` badge. |
| `ev_5e1fcf7ac4067e54e7c4165fedf1a2e6e10308b2e70627048368bbdb880047ab` (screenshot) | Confirmed responsive layout collapsing the 3 panels into a top tab strip (`Sources \| Chat \| Studio`) while keeping the bottom query composer and `"17 sources"` indicator pinned. |
| Official NotebookLM Help docs (`support.google.com`, retrieved 2026-12-11) | Documented free-tier limit (50 sources/notebook), per-source limit (500k words / 200 MB), and explicit failure modes for scanned/non-searchable PDFs and encrypted PDFs. |

---

## 4. Limitations

1. **Authentication gate on write actions:** Creating a private notebook, triggering the `Add sources` modal, observing live upload progress spinners, and testing failed-file rejection inside NotebookLM all require an authenticated private Google session. In the accessible public notebook (`Secrets of the Super Agers`), mutation controls (`More`, `Copy notebook`) are intentionally `[disabled]` and the `Add sources` trigger is absent.
2. **No private API payload inspection:** Because source upload could not be executed unauthenticated, exact XHR/multipart upload endpoints and polling intervals of Google's production backend were not observed and are neither copied nor assumed.
3. **Click timeout on read-only source items:** Attempting a Playwright click on an individual source button inside the public read-only view timed out (`ev_6181b6a3d7f2ef7c6dab1dc5ea520bbb22481707d244bab8c804cbbe3aae6d98`), leaving the inline source-detail drawer uncaptured via live DOM.

---

## 5. Implications for CampusDocs

1. **Active source scoping inside a workspace (`[REA-1]`):** Like NotebookLM's per-source checkboxes and `"17 sources"` chat-bar badge, CampusDocs should let students toggle individual PDFs inside a subject workspace in/out of active RAG retrieval (`is_selected` boolean persisted per document) while enforcing the hard `workspace_id` boundary on the backend.
2. **Explicit multi-stage ingestion states (`[REA-1]`):** Upload UI and backend status tracking must expose granular states (`pending` -> `extracting` -> `indexing` -> `ready` | `low_quality_warning` | `failed`) so students are never left guessing during PyMuPDF extraction and Sentence Transformers embedding on laptop hardware.
3. **Upfront validation & actionable PDF failure reasons (`[REA-1]`):** Because NotebookLM and CampusDocs both face scanned/image-only and encrypted PDFs, CampusDocs must validate MIME type, `%PDF-` magic bytes, file size, encryption flags, and extracted character count per page, returning clear, actionable error messages (`PDF_ENCRYPTED`, `PDF_SCANNED_NO_TEXT`, `PDF_EMPTY`, `FILE_TOO_LARGE`, `UNSUPPORTED_FILE_TYPE`) rather than silent drops.
4. **CampusDocs-calibrated source caps (`[REA-1]`):** Adopting NotebookLM's free-tier mental model of **up to 50 PDFs per workspace** (with a student-laptop-safe **25 MB per PDF** cap vs. NotebookLM's 200 MB cloud limit) prevents ChromaDB/CPU bottlenecks during local demos.
5. **Layout synthesis with `CampusDocUIdemo1/2/3` (`[REA-1]`):** Keep `CampusDocUIdemo3.webp`'s split workspace layout (left navigation rail + conversation list + center PDF viewer + right chat pane) as the primary screen, and integrate `CampusDocUIdemo1.webp` / `CampusDocUIdemo2.webp` as the dedicated **Documents Manager** view with search, folder/workspace filters, grid/list toggle, upload progress indicators, and per-file status badges.
