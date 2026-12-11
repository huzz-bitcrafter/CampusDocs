# REA-2: Citation Behaviour and Source Passage Linking (NotebookLM)

> **Investigation Date:** 2026-12-11
> **Target:** NotebookLM / Gemini Notebook web application (`https://notebooklm.google.com/`, `https://notebook.google.com/notebook/780a38ee-d0a6-4fb1-b255-aa03c8d67dce`)
> **Method:** Scratch Chrome profile (`--remote-debugging-port=9222`) inspected via REA CDP tools (`inspect_web_page`, `capture_browser_scenario`, `capture_web_screenshot`), supplemented by official NotebookLM documentation and `CampusDocUIdemo3.webp`.

---

## 1. What we inspected

1. **Chat panel & grounding affordances in the public notebook (`Secrets of the Super Agers`)** — inspected the `Chat` region, `Query box`, pre-saved `Notes` (`Sample Question: ...`), and grounding disclaimer footer.
2. **Source Viewer & Note triggers** — attempted interactive Playwright clicks via `capture_browser_scenario` on a saved sample note (`Sample Question: What Should I Focus On In My Diet To Expand Healthspan?`) and a source row (`1. Lifestyle+: An Introduction (from Super Agers)`).
3. **Publicly documented NotebookLM citation UX** — verified how inline citation chips, hover snippet previews, and click-to-highlight source jumps operate in authenticated NotebookLM sessions.
4. **Target UI mockup (`CampusDocUIdemo3.webp`)** — examined how the center PDF viewer pane (`Page 1 of 32`, zoom, search, text selection toolbar) pairs side-by-side with the right chat pane.

---

## 2. How it appears to work

### 2.1 Grounded Chat Contract & Disclaimer
- **Strict closed-context framing:** The public landing page (`https://notebook.google/`) explicitly frames the product contract: *"Ask about anything. The responses you get will always be grounded in the information you provide."*
- **Persistent verification disclaimer:** Directly beneath the Chat input bar, NotebookLM displays a fixed reminder: *"Gemini Notebook can make mistakes, so double-check it."*
- **Query submission gating:** The `Submit` button remains `[disabled]` when the `Query box` is empty and indicates the active source count (`17 sources`) right inside the input bar.

### 2.2 Inline Citation Chips & Passage Verification (Documented Behaviour)
- **Inline numbered badges:** Claims inside an assistant response carry compact numbered citation markers (`[1]`, `[2]`, `[3]`) embedded directly at the sentence or clause boundary rather than only in an unlinked bibliography at the bottom.
- **Hover preview snippet:** Hovering a numbered citation chip surfaces a lightweight preview tooltip/card showing the quoted source excerpt and source title without forcing the user to lose their scroll position in Chat.
- **Click-to-jump and highlight:** Clicking a citation chip opens the **Source Viewer** for that exact document, scrolls directly to the cited passage, and highlights the supporting text span in context.
- **Unchecked-source safeguard:** If a source is later deselected or deleted, historical citations cannot open a broken reference silently; the UI indicates source availability state.

---

## 3. Evidence

| Evidence ID / Source | Observation |
| :--- | :--- |
| `ev_752fcfd489212916a6c17e6cd7c14b411f1dedbdf505dfa3ee9e4c6cc682b194` & `ev_979e2eb2ab025eba54641c99cbf29caef735e0244261e30134ca7f01a5ba5e30` | Landing page text observed in accessibility snapshot: *"The responses you get will always be grounded in the information you provide."* |
| `ev_bc7ffff43ffacb8d160303260774047a6ab2e27e67e6bba795f9b75a8636a54a` (`capture_browser_scenario`) | Observed `Chat` region containing `textbox "Query box"`, active source count `"17 sources"`, `[disabled]` `"Submit"` button, and footer notice `"Gemini Notebook can make mistakes, so double-check it."`. Also observed `Notes` section in `Sources` containing saved `Sample Question:` entries. |
| `ev_87f477ea51b594975efcac5a339cc8393a3710bc25a0d1c621d02fbcacafc54c` & `ev_6181b6a3d7f2ef7c6dab1dc5ea520bbb22481707d244bab8c804cbbe3aae6d98` | Playwright click attempts on `Sample Question: What Should I Focus On In My Diet To Expand Healthspan?` and `1. Lifestyle+: An Introduction (from Super Agers)` timed out at 6000–8000 ms in the public read-only notebook view. |
| Official NotebookLM documentation & product guides (retrieved 2026-12-11) | Confirmed inline numbered citation chips (`[1]`, `[2]`), hover excerpt popovers, and click-to-scroll passage highlighting in the Sources viewer. |

---

## 4. Limitations

1. **Live Q&A mutation blocked/avoided in public unauthenticated view:** Submitting a live query against the public notebook was not performed (and private notebook creation is gated behind Google Sign-In), so live streaming citation chip DOM markup and API JSON citation structures were not observed directly over CDP.
2. **Source viewer drawer click timeout:** In the public read-only notebook, clicking the sample note and source item buttons timed out before opening the passage viewer (`ev_87f477ea...`, `ev_6181b6a3...`), so the exact DOM highlighting implementation in NotebookLM's reader could not be captured via CDP.

---

## 5. Implications for CampusDocs

1. **Metadata-derived citations, never LLM-invented filenames/pages (`[REA-2]`):** Just as NotebookLM ties every `[n]` marker to an indexed passage ID, CampusDocs must attach citations deterministically from **ChromaDB chunk metadata** (`document_id`, `file_name`, `page_number`, `chunk_id`, `excerpt`) and run a post-generation **CitationValidator** check before returning any answer.
2. **Two-step citation inspection UX (`[REA-2]` + `CampusDocUIdemo3.webp`):**
   - Inline citation chips (`[1]`, `[2]`) inside the Chat pane show a **hover/focus popover** with `file_name · Page N` and the exact retrieved excerpt.
   - Clicking a citation chip **immediately navigates the center PDF Viewer pane** (`CampusDocUIdemo3.webp`) to `document_id` and `page_number` (`Page X of Y`), highlighting/scoping the supporting excerpt banner.
3. **Permanent side-by-side PDF verification (`[REA-2]` + `CampusDocUIdemo3.webp`):** Unlike NotebookLM's left drawer that replaces the source list when reading a text transcript, `CampusDocUIdemo3.webp` dedicates the entire center pane to the **PDF Page Viewer**. Keeping that center PDF viewer permanently visible next to the Chat pane makes page-number verification instant for students studying syllabi and question banks.
4. **Explicit insufficient-evidence guardrail (`[REA-2]`):** Preserve a visible grounding notice beneath the composer and route low-similarity / ungrounded queries to an explicit insufficient-evidence response with zero fabricated citations.
