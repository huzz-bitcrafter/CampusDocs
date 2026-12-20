# POC-8: Two-Workspace Source-Grounded Explainer Video Report

> **Date:** 2026-12-18 (re-checked against `main` @ `0a4205e` on `2026-12-20`)  
> **Pipeline:** `VectorService.query_workspace` → Gemini structured JSON storyboard (`gemini-3.5-flash-lite`) → `CitationValidator` → Pillow `1280×720` slides (incl. Source Attribution slide) → Piper TTS (`en_US-amy-medium`, `22.05 kHz`) → FFmpeg H.264/AAC MP4  
> **Health verified:** `{"status":"ok","db":"connected","chroma":"connected","ffmpeg":"available","piper":"available","gemini_configured":true,"mode":"live"}`

---

## 1. Two-Workspace Live Artifact Matrix

| Metric | Artifact 1 — Computer Networks (`CS302`) | Artifact 2 — Operating Systems (`CS306`) |
| :--- | :--- | :--- |
| **Workspace** | `QA Computer Networks` | `QA Operating Systems` |
| **Topic** | `TCP Reno Fast Recovery vs TCP Tahoe` | `Coffman Deadlocks, Banker's Algorithm, and Belady's Anomaly` |
| **Artifact ID** | `bca89f64-6ff8-419a-90f2-ff67c9373584` | `7b515e64-2caa-4bb9-886d-e7918253fcc1` |
| **HTTP Create Status** | `202 Accepted` | `202 Accepted` |
| **Observed Pipeline Steps** | `pending:storyboard` → `generating:storyboard` → `generating:narration` → `generating:ffmpeg_mp4` → `ready:done` | `pending:storyboard` → `generating:storyboard` → `generating:slides` → `generating:narration` → `generating:ffmpeg_mp4` → `ready:done` |
| **Generation Wall Time** | `40.86 s` | `70.37 s` |
| **Reported `duration_seconds` (API)** | `81 s` | `77 s` |
| **Actual `ffprobe` MP4 Duration** | **`90.65 s`** | **`86.25 s`** |
| **MP4 File Size** | `1,676,148` bytes (~`1.60 MB`) | `1,528,986` bytes (~`1.46 MB`) |
| **Video Stream** | `h264`, `1280×720` | `h264`, `1280×720` |
| **Audio Stream** | `aac` | `aac` |
| **Slide Count** | `5` slides | `5` slides |
| **Source Attribution Slide** | `true` | `true` |
| **Validated `cited_sources` Count** | `6` | `5` |
| **HTTP Byte-Range (`bytes=0-1023`)** | `206 Partial Content` (`bytes 0-1023/1676148`) | `206 Partial Content` (`bytes 0-1023/1528986`) |
| **Full Download (`?access_token=`)** | `200 OK` | `200 OK` |
| **Cleanup Delete Status** | `204 No Content` | `204 No Content` |

---

## 2. Free-Tier Quota Telemetry

| Snapshot | Model | Tier | RPM Used / Limit | RPD Used / Limit | TPM Used / Limit | `last_429_at` |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **Before run** (incl. 1 RAG + 1 Audio Overview + 2 MP4s) | `gemini-3.5-flash-lite` | `Free Tier` | `0 / 15` | `3 / 1500` | `0 / 250000` | `null` |
| **After run** | `gemini-3.5-flash-lite` | `Free Tier` | `1 / 15` | `7 / 1500` | `992 / 250000` | `null` |

Total Gemini RPD consumed across the entire live verification batch (1 query + 1 Audio Overview + 2 Explainer Videos): **4 requests** (`0.27%` of daily free-tier quota).

---

## 3. Observations & Discrepancies Noted

1. **API `duration_seconds` vs `ffprobe` actual duration:** Reported `duration_seconds` (`81s` / `77s`) reflects summed storyboard estimates and slightly under-reports actual FFmpeg-muxed Piper narration duration (`90.65s` / `86.25s`). Both MP4s are valid playable H.264/AAC files right around the 60–90 s target window.
2. **Pre-existing `ExplainerVideoCard` crash fixed (`PR #36`):** Previously, `GET /workspaces/{wid}/media` returned `audio_overview` artifacts (`storyboard: []`) alongside `explainer_video` artifacts, crashing `StudioDrawer` at `ExplainerVideoCard.tsx:311`. Filtering both `StudioDrawer` and `NotebookStudioPanel` to `artifact_type === 'explainer_video'` and guarding `currentSlide?.cited_sources` resolved the crash completely.
3. **Pre-existing `<video onPlay>` self-pause fixed (`PR #36`):** Code review caught that calling `audioPlayer.stop()` inside `<video onPlay>` previously triggered `pauseActiveDomMedia()`, immediately pausing the MP4. Fixed in `68046bd` with regression coverage in `useAudioPlayer.test.ts`.
