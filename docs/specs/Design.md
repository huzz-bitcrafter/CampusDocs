# CampusDocs — Visual & Interaction Design Specification

> **Design Basis:** Implements the primary workspace layout shown in `CampusDocUIdemo3.webp` and the document management Grid/List views shown in `CampusDocUIdemo1.webp` and `CampusDocUIdemo2.webp`, synthesized into an original CampusDocs visual system enriched with NotebookLM source-scoping (`[REA-1]`), citation passage verification (`[REA-2]`), and media playback ergonomics (`[REA-3]`).  
> **LLM UI Constraint:** All third-party model pills (`GPT-3.5`, `GPT-4`, `Claude`) and paid credit widgets visible in `CampusDocUIdemo3.webp` are explicitly removed and replaced with CampusDocs's **Gemini Free-Tier** status badge and active source counter (`[REA-1]`).  
> **Related Documents:** [PRD.md](./PRD.md) · [Architecture.md](./Architecture.md) · [Rules.md](./Rules.md) · [Phases.md](./Phases.md)

---

## 1. Design Principles

1. **Dual-Pane Academic Verification (`CampusDocUIdemo3.webp` + `[REA-2]`):** Students should never lose sight of their source PDF while chatting. The center PDF Viewer and right Chat Panel remain locked side by side on desktop (`>= 1024px`) so clicking any citation `[1]` jumps straight to the cited page.
2. **Clear Subject Boundaries (`Report §5.2`):** The active subject workspace name (`Computer Networks`, `DBMS`, etc.) and checked source count (`N sources` `[REA-1]`) stay visible in the top bar and composer so students always know what knowledge boundary is active.
3. **Calm Utility with Explicit Status (`[REA-1]`, `[REA-3]`):** Ingestion steps (`extracting`, `indexing`), Gemini free-tier quota headroom, and voice states (`idle`, `listening`, `thinking`, `speaking`) use crisp, high-contrast semantic pills rather than modal interruptions.
4. **Original CampusDocs Identity:** Retains the persistent left icon rail + floating-island workspace surfaces of the shipped frontend baseline (`frontend/src/index.css`) while adopting the finalized dual palette — **Material 3 Academic Light** (`#F0F3F9` canvas, `#FFFFFF` islands/rail, cobalt `#1B57D0`) and **Neutral Obsidian Dark** (`#0E0E10` canvas, `#1E1F20` islands, `#282A2C` tiles/pills, `#141416` rail, sky `#8AB4F8` / cobalt `#2563EB`) — plus distinct typography and custom vector iconography.

---

## 2. Colour Palette (Light & Dark Themes)

All foreground/background pairs target **WCAG 2.1 AA** (`>= 4.5:1` for body text, `>= 3:1` for large text, icons, and borders).

| Semantic Token | Light Theme (Default) | Dark Theme | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-rail` | `#FFFFFF` | `#141416` | Far-left vertical icon navigation rail (`DarkIconRail`) |
| `--bg-obsidian-canvas` | `#F0F3F9` | `#0E0E10` | Outer canvas behind floating islands (`WorkspacesHomePage`, `NotebookStudioSection`) |
| `--bg-island` | `#FFFFFF` | `#1E1F20` | Floating workspace islands (`Sources`, `Studio`, modals) |
| `--bg-tile` | `#F1F4F9` | `#282A2C` | Studio tiles, prompt chips, hover pills |
| `--bg-sidebar` | `#F6F8FC` | `#161719` | Secondary workspace & conversation history sidebar |
| `--bg-canvas` | `#FFFFFF` | `#141517` | Primary top bar, classic split chat background, document cards |
| `--bg-viewer` | `#EEF2F7` | `#161719` | Center PDF page backdrop framing PDF sheets |
| `--bg-surface-muted` | `#F1F4F9` | `#282A2C` | Assistant chat bubbles, search inputs, table headers |
| `--bg-elevated` | `#FFFFFF` | `#1E1F20` | Popovers, citation hover cards, dropdown menus (raised via `--shadow-popover`) |
| `--text-primary` | `#181A20` | `#E3E3E3` | Headings, primary copy, PDF viewer labels |
| `--text-secondary` | `#44474E` | `#C4C7C5` | Subtitles, source metadata, timestamps |
| `--text-muted` | `#6E737D` | `#9AA0A6` | Placeholders, disabled labels |
| `--border-subtle` | `#E1E5EE` | `rgba(255, 255, 255, 0.08)` | Panel dividers, island strokes, list separators |
| `--border-strong` | `#C8D0DF` | `rgba(255, 255, 255, 0.16)` | Active inputs, focus outlines, PDF toolbar border |
| `--accent-primary` | `#1B57D0` | `#2563EB` | Primary CTAs, active nav badges, selected source checkmarks |
| `--accent-sky` | `#1B57D0` | `#8AB4F8` | Dark-mode high-contrast sky highlights, active citation labels |
| `--accent-hover` | `#1D4ED8` | `#3B82F6` | Hover/active states on primary buttons |
| `--accent-soft` | `#E8F0FE` | `#283548` | Active conversation highlight, citation chip background |
| `--user-bubble-bg` | `#181A20` | `#2563EB` | Student prompt bubble (high-contrast pill) |
| `--user-bubble-text` | `#FFFFFF` | `#FFFFFF` | Student prompt text inside bubble |
| `--citation-bg` | `#E8F0FE` | `#283548` | Inline `[1]` citation chip fill (`[REA-2]`) |
| `--citation-text` | `#1B57D0` | `#8AB4F8` | Inline `[1]` citation chip label |
| `--pdf-highlight` | `#FEF08A` | `rgba(245, 158, 11, 0.34)` | Cited passage / text-selection highlight tint |
| `--status-success` | `#15803D` | `#4ADE80` | `ready` index badge, copied/uploaded toast accent |
| `--status-warning` | `#B45309` | `#FBBF24` | `low_quality_warning`, Gemini free-tier approaching limit |
| `--status-error` | `#B91C1C` | `#F28B82` | `failed` PDF (`PDF_ENCRYPTED` / `PDF_SCANNED_NO_TEXT`), `429` |
| `--status-info` | `#0369A1` | `#8AB4F8` | `extracting` / `indexing` spinners, voice `listening` state |

> **Palette sync note:** All tokens above mirror the exact shipped values in `frontend/src/index.css` (**Material 3 Academic Light** + **Neutral Obsidian Dark** with `#0E0E10` canvas, `#1E1F20` floating islands, `#282A2C` tiles/pills, `#141416` left rail, `#8AB4F8` sky accents, `#1B57D0` light cobalt). Computed WCAG contrast ratios are documented in §7.1.

---

## 3. Typography Scale

- **Primary UI Font:** `'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif`
- **Monospace Font (Citations, Page Badges, Error Codes):** `'JetBrains Mono', ui-monospace, monospace`

| Token | Size / Line-Height | Weight | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `--type-page-title` | `22px / 28px` | `700` | `-0.02em` | Documents Manager header (`Documents`), Workspace modal titles |
| `--type-section` | `16px / 22px` | `600` | `-0.01em` | Top bar workspace title, PDF header, Studio/Media drawer heading |
| `--type-card-title` | `14px / 20px` | `600` | `0` | Document grid card titles, Audio Overview / Video card titles |
| `--type-body` | `14px / 22px` | `400` | `0` | Chat messages, assistant answers, modal body text |
| `--type-body-sm` | `13px / 18px` | `500` | `0` | Sidebar conversation list, table cells, filter pills |
| `--type-caption` | `12px / 16px` | `400` | `0.01em` | Timestamps (`12:15 PM`), file sizes (`1.39 MB`), grounding disclaimer |
| `--type-chip` | `11px / 14px` | `600` | `0.02em` | `[1]` citation chips, `Page X of Y`, status badges (`READY`, `FAILED`) |

---

## 4. Spacing, Layout, Radius & Shadow Tokens

### 4.1 Spacing & Structural Dimensions (4px Base Grid)
- **Spacing scale:** `space-1` (`4px`), `space-2` (`8px`), `space-3` (`12px`), `space-4` (`16px`), `space-5` (`20px`), `space-6` (`24px`), `space-8` (`32px`), `space-10` (`40px`).
- **Desktop Layout Dimensions (`>= 1280px`, `CampusDocUIdemo3.webp`):**
  - Left Icon Rail: `56px` fixed width
  - Conversation & Source Sidebar: `256px` fixed width (collapsible to `0px` on `1024px–1279px`)
  - Top Workspace Header: `56px` height + `36px` active-document sub-strip
  - Main Split Stage: Center PDF Viewer (`48%`) + Resizable Divider (`4px`) + Right Chat & Media Panel (`52%`)
  - Notebook Studio Floating-Island Layout (`NotebookStudioSection`, default workspace view): collapsible `Sources` island (`256–288px`) + editorial Chat canvas (fluid) + `Studio` tile panel (`300–320px`), separated by `16px` gutters; islands sit directly on `--bg-obsidian-canvas` with `--radius-lg` + `--shadow-card`. The classic locked split view (`WorkspacePage`) opens via the inline `Split PDF` toggle.

### 4.2 Border Radius & Elevation Shadows
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--radius-sm` | `6px` | Inline citation chips, status badges, icon buttons |
| `--radius-md` | `10px` | Search inputs, document table rows, PDF quick-action bar |
| `--radius-lg` | `14px` | Document cards (`CampusDocUIdemo1`), chat bubbles, Audio/Video cards |
| `--radius-xl` | `20px` | Bottom chat composer bar, modals |
| `--radius-pill` | `9999px` | `+ New Conversation`, filter pills, workspace badges, voice mic ring |
| `--shadow-card` | `0 1px 3px rgba(15, 23, 42, 0.08)` | Document cards, assistant messages |
| `--shadow-popover` | `0 10px 25px -5px rgba(15, 23, 42, 0.14)` | Floating PDF selection toolbar (`Explain / Summarise / Key Points`), citation hover card |
| `--shadow-toast` | `0 12px 28px rgba(15, 23, 42, 0.28)` | Bottom-right toast notification (`CampusDocUIdemo2.webp`) |

---

## 5. Low-Fidelity Wireframes

### 5.1 Screen A: Primary Workspace Split View (`CampusDocUIdemo3.webp` Layout)

```text
+----+------------------+-------------------------------------+--------------------------------------+
| [] | CAMPUSDOCS [v]   | [Logo] Computer Networks (Active)   | [Gemini · Free Tier] [17 sources]    |
|    | [Search conv...] |-------------------------------------| [Quota: OK] [Studio] [Documents]     |
| C  | [+ New Conv]     | Ask me about Unit3_TCP.pdf · View Doc                                      |
| H  |                  +-------------------------------------+--------------------------------------+
| A  | TODAY            |                                     | [Bot] Based on your notes, TCP uses  |
| T  | > Midterm Prep   |        [ PDF PAGE CANVAS ]          | a three-way handshake [1] and slides |
|    |   Module 4 Lab   |                                     | windows for flow control [2].        |
| D  |                  |   +-----------------------------+   |                                      |
| O  | YESTERDAY        |   | Explain | Summarise | Key Pts |   | [1] Unit3_TCP.pdf · p. 4             |
| C  |   Routing Algos  |   +-----------------------------+   | [2] Lecture_06.pdf · p. 11           |
| S  |   OSI Layers     |                                     | (>) Audio Overview · 0:48 · 2 srcs   |
|    |                  |   [Highlighted PDF Paragraph]       | [Create Explainer Video]             |
| U  | [Active Sources] |                                     |                                      |
| P  | [x] Unit3_TCP    |                                     |          +-------------------------+ |
| L  | [x] Lecture_06   |                                     |          | Explain slow start [2]  | |
|    |                  |                                     |          +-------------------------+ |
| -- |                  +-------------------------------------+--------------------------------------+
| ?  |                  | (-) (+) [Search] [Select] Pg 4 / 32 | [Clear] [Ask a question...  ] [Mic][>]|
| *  |                  +-------------------------------------+--------------------------------------+
| @  |                  | Answers strictly grounded in selected workspace PDFs. Always verify citations.|
+----+------------------+-------------------------------------+--------------------------------------+
```

### 5.2 Screen B: Documents Manager View (`CampusDocUIdemo1.webp` & `CampusDocUIdemo2.webp` Layout)

```text
+----+-----------------------------------------------------------------------------------------------+
| [] | Documents                                          [Workspace: Computer Networks v] [+ Upload] |
|    | Manage PDFs in this subject workspace (14 / 50 sources used)                                  |
| C  |-----------------------------------------------------------------------------------------------|
| H  | [Search PDFs...]   [Status: All v]   [Sort: Recent v]   [Select All (x)]   [Grid] | [List]   |
| A  |-----------------------------------------------------------------------------------------------|
| T  |  +------------------+  +------------------+  +------------------+  +------------------+       |
|    |  | [x]   [PDF]      |  | [x]   [PDF]      |  | [ ]   [PDF]      |  | [!]   [PDF]      |       |
| D  |  | Unit3_TCP.pdf    |  | Lecture_06.pdf   |  | Syllabus.pdf     |  | Scan_Old.pdf     |       |
| O  |  | 2.4 MB · 32 pgs  |  | 1.8 MB · 18 pgs  |  | 420 KB · 4 pgs   |  | 4.1 MB · Failed  |       |
| C  |  | [READY]          |  | [INDEXING 65%]   |  | [READY]          |  | [SCANNED NO TEXT]|       |
| S  |  | [Chat]     [...] |  | [Chat]     [...] |  | [Chat]     [...] |  | [Details]  [Del] |       |
|    |  +------------------+  +------------------+  +------------------+  +------------------+       |
| -- |                                                                                               |
| ?  |                                                        +------------------------------------+ |
| *  |                                                        | (v) Unit3_TCP.pdf indexed (32 pgs) | |
| @  |                                                        +------------------------------------+ |
+----+-----------------------------------------------------------------------------------------------+
```

### 5.3 Screen C: Responsive Tablet/Mobile Layout (`< 1024px`, Informed by `[REA-1]`)

```text
+------------------------------------------+
| [=] Computer Networks   [Gemini Free][+] |
+------------------------------------------+
|   Sources    |   PDF Viewer   |   Chat   |
+------------------------------------------+
| Active Tab Content (Full Width)          |
| - Sources: Select all + PDF checkboxes   |
| - PDF Viewer: Page canvas + page nav     |
| - Chat: Grounded answers + [1] chips     |
+------------------------------------------+
| [Ask a question...] [14 srcs] [Mic] [->] |
+------------------------------------------+
```

### 5.4 Workspace Screen Flow Diagram (Mermaid)

```mermaid
flowchart LR
    AUTH["Auth Page\n(Login / Register)"] -->|"Valid JWT"| WS_HOME["Workspaces Home\n(Featured Packs + Recent Grid/List)"]
    WS_HOME -->|"Open workspace / card click"| STUDIO["Notebook Studio\n(Sources + Chat + Studio Islands)"]
    STUDIO -->|"Split PDF toggle / citation jump"| WS_MAIN["Primary Split Workspace\n(Rail + Sidebar + PDF + Chat)"]
    WS_HOME -->|"Card ⋮ → Customize"| CUSTOMIZE["Customize Workspace Modal\n(Cover · Rename · Pinned Summary)"]
    CUSTOMIZE -->|"Save cover / summary"| WS_HOME
    WS_MAIN -->|"Click Documents Icon / Button"| DOCS_MGR["Documents Manager\n(Grid / List + Upload Dropzone)"]
    DOCS_MGR -->|"Click Chat Icon on PDF"| WS_MAIN
    WS_MAIN -->|"Click Studio Toggle"| STUDIO_DRAWER["Media & Explainer Drawer\n(Audio Overviews + MP4 Videos)"]
    WS_MAIN -->|"Click Citation [1]"| PDF_JUMP["Center PDF Viewer\nJumps to document_id + page_number"]
    PDF_JUMP -->|"Select Text -> Explain/Summarise"| WS_MAIN
    WS_MAIN -->|"Click Settings Gear"| SETTINGS["Settings Modal\n(Theme, Gemini Quota, Voice Diagnostics)"]
```

### 5.5 Screen D: Workspaces Home (`WorkspacesHomePage`)

```text
+----+---------------------------------------------------------------------------------------------+
| [] | CAMPUSDOCS                            [ Search workspaces... ]    [ (Sun | Moon) ]  (A)     |
|    |---------------------------------------------------------------------------------------------|
|    | Good evening, Ananya                                  [ Grid | List ]    [+ New Workspace] |
| C  |---------------------------------------------------------------------------------------------|
| H  | FEATURED STUDY PACKS                                                                        |
|    |  +---------------------------+  +---------------------------+  +---------------------------+ |
| D  |  | [cover] Semester Sprint   |  | [cover] S7 ECE Bundle     |  | [cover] Regents Pack      | |
| O  |  | 6 workspaces · updated    |  | 4 workspaces · updated    |  | 5 workspaces · updated    | |
| C  |  +---------------------------+  +---------------------------+  +---------------------------+ |
| S  | RECENT WORKSPACES (Grid)                                                                    |
|    |  +---------------------------+  +---------------------------+  +---------------------------+ |
|    |  | [cover] Computer Networks |  | [cover] DBMS              |  | [cover] Digital Electron. | |
|    |  | S7 · 17 sources           |  | S6 · 9 sources            |  | S6 · 12 sources           | |
|    |  | Updated 2h ago      [⋮]   |  | Updated 1d ago      [⋮]   |  | Updated 3d ago      [⋮]   | |
|    |  +---------------------------+  +---------------------------+  +---------------------------+ |
+----+---------------------------------------------------------------------------------------------+
(A) Segmented Sun|Moon appearance switcher in the top taskbar sets the app-wide light/dark theme class.
[⋮] = per-card overflow menu: Open · Customize · Delete. List view mirrors rows with the same metadata.
```

### 5.6 Screen E: Notebook Studio — Floating-Island 3-Column Workspace (`NotebookStudioSection`)

```text
+----+---------------------------------------------------------------------------------------------+
| [] | Computer Networks             [Gemini · Free Tier] [17 sources]    [Studio] [Split PDF]      |
|    |---------------------------------------------------------------------------------------------|
|    |+-----------------+  +---------------------------------------------+  +--------------------+ |
|    || SOURCES  [(v)]  |  | EDITORIAL CHAT CANVAS (unboxed)             |  | STUDIO (6 tiles)   | |
|    || [+ Upload]      |  |                                             |  | +----------------+ | |
| D  || [x] Unit3_TCP   |  |  ┌──────────┐  ┌──────────┐  ┌──────────┐   |  | | Audio Overview | | |
| O  || [x] Lecture_06  |  |  │ Explain  │  │ Summarise│  │ Key Pts  │   |  | +----------------+ | |
| C  || [ ] Syllabus    |  |  └──────────┘  └──────────┘  └──────────┘   |  | | Explainer Video| | |
| S  || ...             |  |                                             |  | +----------------+ | |
|    || "17 sources"    |  |  [Bot] Grounded answer text [1] [2] …       |  | | Split PDF  (->)| | |
|    |+-----------------+  |  (>) Audio Overview · 0:48 · 2 srcs         |  | +----------------+ | |
|    |                     |                                             |  | + 3 muted v2 tiles | |
|    |                     |  ( floating pill composer                   |  +--------------------+ |
|    |                     |    [ Ask a question...          ] [Mic][>] )|                         |
|    |                     +---------------------------------------------+                         |
+----+---------------------------------------------------------------------------------------------+
Islands (--radius-lg + --shadow-card) float on --bg-obsidian-canvas with 16px gutters; Sources collapses to a rail pill.
```

### 5.7 Customize Workspace Modal + Workspace Hero Banner

```text
        +---------------------------------------------------------------+
        | Customize the experience of "Computer Networks"           [X] |
        |---------------------------------------------------------------|
        | COVER IMAGE                                                   |
        |   +-----------------------+   [ Upload ]                      |
        |   | current cover thumb   |   PNG / JPG / WebP · <= 5 MB      |
        |   +-----------------------+   [ Trash ] (when cover present)  |
        | WORKSPACE NAME    [ Computer Networks                   ]     |
        | PINNED SUMMARY    ( ) Auto from sources   (•) Custom          |
        |   [ One-paragraph scope note shown on the hero banner   ]     |
        |                                              [Cancel] [Save]  |
        +---------------------------------------------------------------+

+---------------------------------------------------------------------------------------------+
| [ hero cover image with gradient scrim ]       Computer Networks · S7 · ECE                 |
|                                                Pinned summary: scope note strip…            |
+---------------------------------------------------------------------------------------------+
```

---

## 6. Component Inventory

| Component | Purpose & Source Trace | Key Props / States & Behaviour |
| :--- | :--- | :--- |
| **`UploadDropzone`** | Multi-PDF drag-and-drop & file picker (`[REA-1]`, `Guide W3`) | Accepts `.pdf` (`<= 25 MB`, workspace `< 50` docs). Displays client-side pre-checks and real-time server status badges (`pending` -> `extracting` -> `indexing` -> `ready` \| `low_quality_warning` \| `failed`). |
| **`SourceList` & `DocumentsManager`** | Workspace PDF management (`CampusDocUIdemo1/2`, `[REA-1]`) | Grid (`CampusDocUIdemo1`) & Table (`CampusDocUIdemo2`) views; search/status filter; `Select all` & per-PDF `is_selected` checkboxes syncing the `"N sources"` composer counter; delete action with confirmation dialog (`0` vectors left). |
| **`WorkspaceSwitcher`** | Subject isolation selector (`Report §5.2`, `POC-5`) | Dropdown in sidebar/header switching `activeWorkspaceId`, plus `+ New Workspace`, rename, and delete actions. Switching resets active chat thread and PDF viewer immediately. |
| **`PdfViewerPane`** | Center document pane (`CampusDocUIdemo3`, `[REA-2]`) | Renders authenticated PDF pages via `pdfjs-dist`; supports Zoom `-` / `+`, text search, `< Page X of Y >`, and **floating selection quick bar** (`Explain`, `Summarise`, `Key Points`) when text is highlighted. |
| **`ChatPanel` & `ComposerBar`** | Grounded Q&A thread (`CampusDocUIdemo3`, `POC-4`, `POC-6`) | Displays user/assistant bubbles, timestamps, copy/helpful actions, explicit insufficient-evidence cards (`POC-6`), Gemini `429` cooldown banner, clear button, `"N sources"` chip, voice mic trigger, and send button. |
| **`CitationChip`** | Inline `[n]` citation badge (`[REA-2]`, `POC-4`) | Renders `[1]`, `[2]` inline plus source summary pills (`file_name · p. N`). Hover/focus shows excerpt popover; click navigates `PdfViewerPane` to that exact document and page and displays an excerpt banner. |
| **`AudioPlayer`** | Per-answer Audio Overview & TTS controls (`Report §5.4`, `POC-7`, `[REA-3]`) | Compact inline card on assistant answers: `Play / Pause / Replay / Stop`, speed selector (`1.0x`, `1.25x`, `1.5x`), progress indicator, `"N sources"` metadata, and non-blocking concurrent browsing. |
| **`VideoCard`** | Source-grounded Explainer Video card (`Report §5.4`, `POC-8`, `[REA-3]`) | Displays topic title, pipeline stepper (`Storyboard` -> `Slides` -> `Narration` -> `MP4`), `duration · source count` badge, inline HTML5 `<video>` player with captions, and MP4 download button (or narrated-slides fallback if cut-line applies). |
| **`SettingsModal`** | Preferences & Gemini Free-Tier diagnostics (`User Prompt`) | Light/Dark theme switcher, Gemini Free-Tier usage indicator (`RPM / RPD` from `/usage/quota`), Browser Speech API compatibility check, and optional auto-speak voice toggle. |
| **`ErrorBanner` & `Toast`** | Actionable error & confirmation feedback (`CampusDocUIdemo2`, `Rules §2`) | Bottom-right high-contrast toast (`Document deleted`, `PDF indexed`) and inline recoverable error banners (`PDF_ENCRYPTED`, `PDF_SCANNED_NO_TEXT`, `GEMINI_RATE_LIMITED`, `NO_ACTIVE_SOURCES`). |
| **`EmptyState`** | First-run guidance (`[REA-1]`) | Empty workspace state (`Drop lecture PDFs here to begin`) and new conversation state (`3` workspace-aware starter prompts + `"N sources selected"` badge). |
| **`WorkspacesHomePage`** | Landing dashboard after login (`CampusDocUIdemo1.webp` cover-grid lineage) | Featured study packs row + Recent Workspaces in Grid/List; cover thumbnails (`cover_image_url`), `doc_count` · `updated_at` metadata, card `⋮` menus (`Open`, `Customize`, `Delete`), `+ New Workspace` CTA, `DashboardSettingsPopover`, and segmented `Sun \| Moon` appearance switcher in the top taskbar. |
| **`NotebookStudioSection`** | Floating-island 3-column default workspace (`[REA-1]`–`[REA-3]`) | Collapsible `NotebookSourcesPanel` island (`UploadDropzone` + `is_selected` checkboxes + live `"N sources"` counter), unboxed editorial `NotebookChatPanel` (3-card starter prompt grid + floating pill composer + `CitationChip` answers + inline `AudioOverviewPlayer`), and `NotebookStudioPanel` (6 tiles: Audio Overview, Explainer Video, `Split PDF` toggle -> `WorkspacePage`, plus v2 tiles muted until post-MVP). |
| **`CustomizeWorkspaceModal` & `WorkspaceHeroBanner`** | Workspace personalisation (`Architecture.md §8` cover + pinned-summary endpoints) | Modal: cover image upload (`POST /workspaces/{wid}/cover`, PNG/JPG/WebP `<= 5 MB`, client-side pre-check), workspace rename, `Auto` vs `Custom` pinned summary toggle + textarea (`PATCH /workspaces/{wid}`). Banner: hero cover (`cover_image_url`), workspace title, subject strip, pinned-summary line. |

---

## 7. Accessibility Notes (WCAG 2.1 AA)

1. **Contrast Verification (Shipped `frontend/src/index.css` tokens, WCAG-computed):**
   - Light mode `#181A20` on `#FFFFFF` (`17.4:1`), `#44474E` on `#FFFFFF` (`9.3:1`), `#6E737D` on `#FFFFFF` (`4.8:1`; note `4.3:1` on `#F0F3F9` outer canvas — tighten if needed in Phase 6), `#1B57D0` on `#E8F0FE` (`5.5:1`), `#FFFFFF` on `#1B57D0` (`6.3:1`).
   - Dark mode `#E3E3E3` on `#0E0E10` (`15.0:1`), `#E3E3E3` on `#1E1F20` (`12.9:1`), `#C4C7C5` on `#1E1F20` (`9.7:1`), `#9AA0A6` on `#0E0E10` (`7.3:1`), `#9AA0A6` on `#1E1F20` (`6.3:1`), `#8AB4F8` on `#283548` (`5.9:1`), `#8AB4F8` on `#1E1F20` (`7.8:1`), `#FFFFFF` on `#2563EB` (`5.2:1`).
2. **Keyboard Navigation:**
   - Full `Tab` order flows logically: Dark Rail -> Workspace/Conversation Sidebar -> PDF Controls -> Chat History & Citation Chips -> Composer Bar -> Mic/Send.
   - `Enter` / `Space` activates citation chips, source checkboxes, and Audio/Voice buttons; `Escape` dismisses open citation popovers, selection quick bars, and modals.
   - `Left` / `Right` arrow keys navigate PDF pages when focus is inside the PDF pagination bar.
3. **Screen-Reader Semantics:**
   - Landmarks: `<nav aria-label="Primary navigation">`, `<aside aria-label="Workspace conversations and sources">`, `<section aria-label="Document viewer">`, `<main aria-label="Grounded Q&A chat">`.
   - Dynamic announcements via `aria-live="polite"`: document indexing completion, live recognized speech transcript, Gemini rate-limit countdowns, and insufficient-evidence notices.
   - Citation chips announce full context (`aria-label="Citation 1: Unit3_TCP.pdf page 4"`).

---

## 8. Voice-UI Interaction States *(Report §5.4; Guide `POC-7`, Table 5)*

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Listening: Click Mic (STT supported)
    Idle --> Unsupported: Browser lacks SpeechRecognition
    Listening --> Thinking: Final transcript / Submit
    Listening --> Idle: Click Cancel / Silence timeout
    Thinking --> Speaking: Grounded answer ready (Voice/Audio mode)
    Thinking --> Idle: Insufficient evidence / Error (Text shown)
    Speaking --> Idle: Playback ends OR Click Stop / Interrupt
    Speaking --> Listening: Click Mic (Cancels TTS immediately & starts listening)
```

| State | Visual Indicator | Audio / Input Behaviour | Keyboard & Accessibility |
| :--- | :--- | :--- | :--- |
| **`idle`** | Neutral Mic icon button inside composer; text box fully active. | No microphone capture; no TTS active. | `aria-label="Start voice question"`, `aria-pressed="false"`. |
| **`listening`** | Pulsing `--status-info` (`#0369A1` / `#8AB4F8`) ring around Mic button + animated waveform dot + interim transcript preview in composer. | Browser `SpeechRecognition` active; immediately stops any playing `SpeechSynthesis` before opening mic (`interruptible playback`). | `aria-pressed="true"`, live transcript in `aria-live="polite"` status label; `Escape` cancels recording. |
| **`thinking`** | Subtle `--accent-primary` spinner replacing Send button; composer shows `"Searching workspace sources..."`. | Wait for `POST /query` RAG + Gemini response. Text history remains readable and PDF viewer remains interactive. | `aria-busy="true"` on status region; non-blocking to PDF viewer. |
| **`speaking`** | Active equalizer bars + prominent **Stop / Pause** control in both the message Audio Overview bar and composer status strip. | Browser `SpeechSynthesis` speaks grounded answer or Audio Overview script. Clicking **Stop** or clicking **Mic** halts speech immediately via `window.speechSynthesis.cancel()`. | `aria-label="Stop spoken answer"`; `Space` toggles Pause/Resume when focused on player. |
| **`unsupported`** | Muted Mic icon with info tooltip (`"Voice input unsupported in this browser; use text input"`). | Feature-detected on mount (`'SpeechRecognition' in window \|\| 'webkitSpeechRecognition' in window`). Text input and PDF viewing remain 100% functional (`Guide POC-7, Table 5`). | Clear `aria-describedby` explanation; never hides text composer. |
