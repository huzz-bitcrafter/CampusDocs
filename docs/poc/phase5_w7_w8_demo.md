# Phase 5 W7/W8 Exit Checklist & Stabilization Demo Verification

> **Date:** 2026-12-20  
> **Branch / Baseline:** `main` @ `0a4205e` (`PR #30`–`#37` merged)  
> **Live Stack:** FastAPI `127.0.0.1:8000` (`db: connected`, `chroma: connected`, `ffmpeg: available`, `piper: available`, `gemini_configured: true`) + Vite `localhost:3000` (`VITE_USE_MOCK_API="false"`)

---

## 1. W7-Exit Checklist (Voice & Audio Overviews)

| Check | Requirement | Result | Evidence |
| :--- | :--- | :---: | :--- |
| Spoken Q&A + interruptible playback | Voice input cancels active TTS immediately before listening | **PASS** | Live Chrome QA: `Interrupt speech and ask` stopped `AudioOverviewPlayer` (`Speaking…` → `Audio Ready`), opened mic (`Listening…`), stopped cleanly on click; `useVoiceInput.ts` adds `90ms` drain yield. |
| Audio Overview play/pause/resume/speed/stop/replay | Reliable playback in Chrome & Edge without wedge or dead Replay | **PASS** | Chrome (live interactive) + Edge `Edg/159.0.0.0` (8/8 transitions PASS, `0` console/network errors). |
| Server-generated Piper Audio Overview WAV | Valid `22.05 kHz` WAV downloadable via `?access_token=` with isolation | **PASS** | `808,212` bytes, `22,050 Hz`, `18s`, `8.2s` synthesis, HTTP `200` download, cross-user `403/404`. |
| Fallback when speech APIs missing | Graceful feature detection with no console crash | **PASS** | `useVoiceInput` `'unsupported'` state; `useAudioPlayer` timer fallback & `not-allowed` short-circuit (`68046bd`). |
| Firefox cross-browser verification | Optional matrix item | **UNTESTED** | Firefox not installed on host machine (disclosed in `docs/poc/poc7_voice_report.md`). |

## 2. W8-Exit Checklist (Explainer Videos & Stability)

| Check | Requirement | Result | Evidence |
| :--- | :--- | :---: | :--- |
| Two workspaces → two 60–90s grounded MP4s | Valid H.264/AAC MP4s with Source Attribution slide | **PASS** | `CS302` (`90.65s`, `1.60 MB`, 5 slides, 6 refs) & `CS306` (`86.25s`, `1.46 MB`, 5 slides, 5 refs) — `docs/poc/poc8_explainer_report.md`. |
| Inline playback & Byte-Range downloads | `?access_token=` + HTTP `206 Partial Content` | **PASS** | Both MP4s returned `206` on `bytes=0-1023` and `200` on full download. |
| Studio Drawer crash safety | `audio_overview` artifacts never crash Explainer Video Studio | **PASS** | Live Chrome QA: opened Studio Drawer with `audio_overview` present → `"No explainer videos in General Coursework yet"`, `0` errors. |
| Contract audit | Zero deferred Phase-5 routes | **PASS** | `scripts/contract_audit.py`: `28/28` matched, `phase5_deferred: 0`. |
| Phase 2 POC regression | Metadata integrity, isolation, deletion cleanup | **PASS** | `run_poc_suite.py --phase 2`: `64/64` chunks (`100.0%`), `0` leaks, `0` residual vectors. |
| Lighthouse Accessibility (zero extensions) | Home Page & Split PDF Workspace | **PASS** | Home Page: **`100/100`**, Best Practices **`100/100`**, `0` console errors. Split PDF Workspace (with `1.0x` active Audio Overview button visible): **`100/100`**, Best Practices **`100/100`**, `0` failing accessibility nodes (`color-contrast` on `1.0x` resolved by `4860361`). |
