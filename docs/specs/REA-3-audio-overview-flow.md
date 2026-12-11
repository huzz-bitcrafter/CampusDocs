# REA-3: Audio Overview Generation, Playback, and Download Flow (NotebookLM)

> **Investigation Date:** 2026-12-11
> **Target:** NotebookLM / Gemini Notebook web application (`https://notebooklm.google.com/`, `https://notebook.google/`, `https://notebook.google.com/notebook/780a38ee-d0a6-4fb1-b255-aa03c8d67dce`)
> **Method:** Scratch Chrome profile (`--remote-debugging-port=9222`) inspected via REA CDP tools (`inspect_web_page`, `capture_browser_scenario`), supplemented by official NotebookLM Help documentation.

---

## 1. What we inspected

1. **Public landing page media showcase (`https://notebook.google/`)** — verified Studio artifact types listed in the public feature overview (`Audio Overviews`, `Video Overviews`, `Mind Maps`, `Reports`, `Flashcards`, `Quizzes`, `Data Tables`, `Infographics`, `Slide Decks`).
2. **Studio panel in the live public notebook (`https://notebook.google.com/notebook/780a38ee-d0a6-4fb1-b255-aa03c8d67dce`)** — inspected accessibility controls for Audio Overviews, duration/source-count/age metadata, `Play` buttons, `More` overflow controls, and language generation prompts.
3. **Official NotebookLM Audio Overview documentation** — reviewed documented generation customization options (format, length, language, custom focus prompt), background async generation, playback controls, Interactive Mode (join by voice), and download behaviour.

---

## 2. How it appears to work

### 2.1 Studio Discovery & Card Structure
- **Dedicated Studio panel:** Audio Overviews live in the right-hand `Studio` panel (collapsible via `Collapse studio panel`, or via the `Studio` tab on narrower screens).
- **Audio Overview artifact card:** Each generated Audio Overview appears as a compact card containing:
  - Concise title (e.g., `"5 Surprising Facts About Your Healthspan"`).
  - Compact metadata subtitle: `Duration · Source count · Relative age` (e.g., `"10:26 · 17 sources · 503d ago"`).
  - Direct **`Play`** button (triggering non-blocking audio playback while the student continues reading sources or chatting).
  - Enabled **`More`** menu button (providing playback speed, download, and management actions).

### 2.2 Generation, Playback, Interactive Voice & Download Flow (Documented Behaviour)
- **Async background generation:** Triggering Audio Overview generation runs asynchronously in the background so users can continue reading or chatting in the notebook until the audio artifact is ready.
- **Customization before generation:** Users can choose format (`Deep Dive`, `Brief`, `Critique`, `Debate`), target length (`Shorter`, `Default`, `Longer`), output language, and an optional focus prompt steering what sources/topics to emphasize.
- **Playback controls:** Supports play, pause, seek/scrub, playback speed adjustment, and background listening across panel switches.
- **Interactive Mode (Beta):** Users can tap `Join` during playback, speak a follow-up question via microphone, receive a source-grounded spoken response, and resume listening.
- **Download:** Users can download the generated audio file from the `More` menu for offline revision (unless source rights disable download).

---

## 3. Evidence

| Evidence ID / Source | Observation |
| :--- | :--- |
| `ev_752fcfd489212916a6c17e6cd7c14b411f1dedbdf505dfa3ee9e4c6cc682b194` & `ev_979e2eb2ab025eba54641c99cbf29caef735e0244261e30134ca7f01a5ba5e30` | Landing page resource inventory and accessibility nodes list `Audio Overviews` and `Video Overviews` among Studio outputs. |
| `ev_bc7ffff43ffacb8d160303260774047a6ab2e27e67e6bba795f9b75a8636a54a` (`capture_browser_scenario`) | Observed live `Studio` panel accessibility tree in public notebook: `heading "Studio"`, `button "Collapse studio panel"`, language prompt `"Create an Audio Overview in: ..."`, and two Audio Overview cards: `"5 Surprising Facts About Your Healthspan 10:26 · 17 sources · 503d ago"` and `"Extend Your Healthspan: ... 32:04 · 16 sources · 518d ago"`, each paired with an enabled `button "Play"` and `button "More"`. |
| Official NotebookLM Help documentation (`support.google.com`, retrieved 2026-12-11) | Documented Studio panel trigger, async background generation, format/length/focus customization, playback speed control, Interactive Mode (`Join` voice question), and audio file download from the `More` menu. |

---

## 4. Limitations

1. **Generation & download mutation not triggered:** Triggering a new Audio Overview generation job or opening/exercising a file download requires an authenticated user-owned notebook; on the public read-only notebook, creating new outputs is gated.
2. **Audio stream codec / network trace not captured:** Because `Play` was not exercised to completion after `open_source` timed out in the same scenario (`ev_6181b6a3...`), NotebookLM's internal TTS/audio-streaming CDN format was not observed over CDP network capture.

---

## 5. Implications for CampusDocs

1. **Per-answer Audio Overview + inline controls (`[REA-3]` + Report §5.4):** While NotebookLM places notebook-wide Audio Overviews in a separate `Studio` panel, CampusDocs's submitted scope requires a **per-answer Audio Overview** alongside every grounded chat response, plus optional audio download/replay. Embedding a compact audio mini-player directly on each assistant message card (with **Play / Pause / Replay / Interrupt / Speed** controls and a **Download Audio** option when server-synthesized audio or cached speech output is available) matches both the Report and NotebookLM's `Play` + `More` ergonomics.
2. **Non-blocking playback & interruptibility (`[REA-3]` + Report §5.4):** Playing an Audio Overview or live spoken answer must never lock the Chat input or PDF Viewer; starting a new voice query or clicking **Stop / Interrupt** immediately cancels active `SpeechSynthesis` or audio playback.
3. **Browser-native first + graceful fallback (`[REA-3]` + Guide POC-7):** CampusDocs targets browser `SpeechSynthesis` API first (zero external TTS API cost, works offline during demos) with feature detection across Chrome, Firefox, and Edge. Note that browser `SpeechSynthesis` does not directly emit a downloadable MP3/WAV file; therefore, if downloadable audio is desired in v2 (or when generating narration WAV/MP3 via server-side TTS during POC-8 explainer video assembly), the `More` menu offers **Download MP3/WAV** only for server-rendered audio artifacts, while browser `SpeechSynthesis` focuses on Play / Pause / Replay / Interrupt.
4. **Source-count provenance on media artifacts (`[REA-3]`):** Following NotebookLM's `"10:26 · 17 sources"` metadata badge pattern, every CampusDocs Audio Overview and Explainer Video card should display `duration · source citations · generated timestamp` so students always know which documents grounded the media.
