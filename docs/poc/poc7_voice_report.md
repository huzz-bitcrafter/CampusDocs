# POC-7 voice and Audio Overview verification

## Piper playback on 2026-12-22

At baseline `0010021`, the browser spoke the returned text as soon as the POST finished. The server was still generating the Piper recording. Replay and Studio could also bypass the WAV.

Both chat layouts and Studio now check the requested recording's identity and status before playing a protected WAV. The player uses native media time, releases replaced blob URLs and cancels pending requests on navigation. Studio retrieves passages from the selected indexed PDFs and validates the citation markers before synthesis. The cache separates selections, topics, voices and model versions. The database migration `47f62a7b52d9` keeps existing recording metadata nullable.

| Headless browser | Live WAV playback | Reload and split view | Amy and Ryan | Blocked playback and retry |
| --- | --- | --- | --- | --- |
| Chrome 159.0.8154.110 | Pass | Pass | Pass | Pass |
| Microsoft Edge 159.0.4402.72 | Pass | Pass | Pass | Pass |
| Firefox 162.0.1 (Playwright) | Pass | Pass | Pass | Pass |

Each browser played five authenticated WAVs. The regression exercise held the status response, canceled the first request, reused the pending or ready recording, checked 1×, 1.25× and 1.5×, paused, resumed and replayed. It reloaded the page, simulated blocked autoplay and checked that Resume reused the file. Switching the narrator produced a different recording and the selection survived reload. A workspace change during preparation did not restart playback.

No browser speech calls occurred on the live Piper path. A simulated 403 hid the fallback. A simulated synthesis failure offered browser speech only after an authorized script was returned. The test used a simulated microphone to check interruption without recording a person. A separate mock-mode Chrome run checked Studio's demo label and browser speech call.

### Evidence and limits

| Check | Result |
| --- | --- |
| Backend suite | 61 passed, including cache concurrency, retries, access checks, missing files, HTTP byte ranges and source isolation |
| Frontend suite | 53 passed, including request cancellation, metadata mismatches, authenticated downloads and native playback events |
| TypeScript and Vite | Passed for the app. Live and mock bundles built with the existing chunk-size warning above 500 kB. |
| API audit | 30 of 30 routes matched and seven live check groups passed, including the voice catalog |
| POC-4, live Gemini | 3 of 3 grounded answers, 10 verified citations and zero fabricated mismatches |
| POC-5 | Zero leaks in either direction and zero residual vectors after deletion |
| POC-6, live Gemini | 4 of 4 unsupported questions declined |
| Studio smoke test | A one-page TCP study PDF passed through extraction, embeddings, retrieval, live Gemini and local Piper. The script cited the selected document. Amy produced 35.827 s and Ryan 29.326 s at 22,050 Hz. |

The browser fixture uses a fixed language model response, isolated SQLite data and real local Piper. The separate live smoke test checked the generation pipeline. Automated checks verify playback and non-silent output. They do not measure perceived naturalness, physical speaker output or dictation accuracy.

### Repeat the browser check

Install the frontend and backend dependencies, configure [Piper](../../README.md#audio-and-narration) and make port 18762 available. A second configured voice enables the switching assertions. Run the following from the repository root in PowerShell with Chrome and Edge installed.

```powershell
$tools = Join-Path $env:TEMP "campusdocs-browser-tools"
npm.cmd install --prefix $tools playwright-core@1.66.1
$env:NODE_PATH = Join-Path $tools "node_modules"
node "$env:NODE_PATH\playwright-core\cli.js" install firefox
foreach ($browser in "chrome", "msedge", "firefox") {
    .\backend\.venv\Scripts\python.exe scripts\check_audio_browser.py $browser
    if ($LASTEXITCODE -ne 0) { throw "Browser check failed for $browser" }
}
```

The [Python fixture](../../scripts/check_audio_browser.py) builds a temporary live frontend and starts a loopback API. The [browser assertions](../../scripts/check_audio_browser.cjs) use Playwright. Neither test needs real account credentials.

---

## Historical browser speech baseline

The following 2026-12-20 results describe the previous player. The Piper verification above supersedes them for live Audio Overviews.

> **Date:** 2026-12-20  
> **App Under Test:** `http://localhost:3000` (live FastAPI `http://127.0.0.1:8000/api/v1`)  
> **Baseline Commit:** `main` @ `0a4205e` (`PR #36` + `PR #37` merged)  
> **TTS Engine (Server):** `piper` (`C:\Tools\piper\piper.exe`, `en_US-amy-medium.onnx`, `22,050 Hz` WAV)  
> **TTS Engine (Browser Live Playback):** `window.speechSynthesis` (sentence-chunked via `splitSpeechChunks`, `AudioPlaybackController`)

---

## 1. Cross-Browser Compatibility Matrix

| Browser | Version / Mode | `SpeechRecognition` | `SpeechSynthesis` | Voices | Play / Pause / Resume | Speed (`1.0x`/`1.25x`/`1.50x`) | Stop → Replay | Mic Interrupt | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Google Chrome** | Desktop (live interactive via Chrome DevTools MCP) | Supported (`webkitSpeechRecognition`) | Supported | System voices available | **PASS** | **PASS** (no abort/wedge) | **PASS** (restarts immediately) | **PASS** (stops Audio Overview, starts Listening) | **PASS** |
| **Microsoft Edge** | `Edg/159.0.0.0` (headless CDP, `--autoplay-policy=no-user-gesture-required`) | Supported (`webkitSpeechRecognition`) | Supported | `326` voices detected | **PASS** | **PASS** (`1.25x`, `1.50x`, paused `1.0x`→`Resume`) | **PASS** (`afterStop` → `afterReplay`) | Not audio-looped in headless mode (API + hook covered by unit test) | **PASS** |
| **Mozilla Firefox** | Not installed on host | — | — | — | — | — | — | — | **UNTESTED (not installed)** |

> **Headless Edge Autoplay Policy Finding (`diag_edge.py`):** When Edge ran *without* `--autoplay-policy=no-user-gesture-required`, asynchronous `speechSynthesis.speak()` fired after `await fetch('/audio-overview')` returned `error: 'not-allowed'`. Previously, `useAudioPlayer` fell through all remaining chunks on error; `PR #36` (`68046bd`) now short-circuits immediately on `'not-allowed' | 'synthesis-unavailable' | 'audio-busy'`, cleanly transitioning to `"Audio Ready"` without hammering remaining chunks.

---

## 2. Stabilized Audio Lifecycle & Defects Fixed (`PR #36`)

1. **Speed change abort & Chromium SAPI5 wedge (`useAudioPlayer.ts`):** Added monotonic `seq` token guard on `onEnd`/`onError`, `35ms` post-`cancel()` flush yield when `speaking || pending`, and `<= 180`-char sentence chunking (`splitSpeechChunks`).
2. **`Replay` after `Stop` no-op (`useAudioPlayer.ts`, `AudioOverviewPlayer.tsx`, `NotebookStudioPanel.tsx`):** Preserved `lastTrack` across `stop()`; wired `AudioOverviewPlayer` `Replay` to `isCurrent ? onReplay : onPlay` and Deep Dive `Replay` to `isDeepDiveActive ? replay : play`.
3. **Mic interruption drain race (`useVoiceInput.ts`):** Added `90ms` drain yield before `recognition.start()` when cancelling active TTS, and guarded rapid double-clicks during the delay.
4. **Preventing `<video>` / TTS overlap (`ExplainerVideoCard.tsx`, `useAudioPlayer.ts`):** Removed `pauseDomMedia()` from `stop()` so `<video onPlay>` calling `onStopNarration()` no longer pauses itself; kept `pauseDomMedia()` inside `play()` so TTS stops competing DOM media. Guarded unmount & `hasLiveVideo` transitions to stop only that card's own narration.
5. **Fallback behavior when speech APIs are missing:** Feature detection in `useVoiceInput` (`!isSupported` → `'unsupported'` state, disabled mic button with tooltip) and `useAudioPlayer` (visual timer fallback when `speechSynthesis` is absent or throws).

---

## 3. Server-Generated Piper Audio Overview WAV Check

Verified live against `POST /api/v1/workspaces/{wid}/messages/{mid}/audio-overview`:

- **Lifecycle observed:** `pending:narration` → `generating:narration` → `ready:done` (`8.2s` elapsed)
- **Output file:** `808,212` bytes, `RIFF`/`WAVE`, **`22,050 Hz`**, `18s` duration, `Content-Type: audio/wav`
- **Download auth (`?access_token=`):** HTTP `200 OK`
- **Cross-user isolation:** HTTP `403` / `404` for unauthorized user `qa.audit+iso@campusdocs.local`

---

## 4. Automated Verification Coverage

- `frontend/src/hooks/useAudioPlayer.test.ts`: **`4 passed`** (`splitSpeechChunks`, replay after stop + stale `onerror` guard + paused speed change, multi-chunk completion, `stop()` video-safe + `not-allowed` short-circuit + `resume()` guard).
- `frontend/src/components/media/mediaControls.test.tsx`: **`5 passed`** (empty-storyboard MP4 guard, `StudioDrawer` & `NotebookStudioPanel` `explainer_video` filtering, `getSlideDurationMs`, stopped `AudioOverviewPlayer` controls).
- `backend/tests/` (`pytest backend -q`): **`53 passed`** (`27.96s`).
