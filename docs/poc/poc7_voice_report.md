# POC-7: Voice Interaction & Browser Speech Matrix Report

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
