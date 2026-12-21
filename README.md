<div align="center">

# <img src="docs/assets/brand/campusdocs.svg" alt="CampusDocs — One course. One workspace." width="100%">

**Ask your course PDFs a question. Open the page that answers it.**

[![Phase 5 complete](https://img.shields.io/badge/Phase_5-complete-18794e)](#roadmap)
[![Backend tests](https://img.shields.io/badge/pytest-53_passed-2459c4)](#verification)
[![Frontend tests](https://img.shields.io/badge/Vitest-32_passed-2459c4)](#verification)
[![Local narration](https://img.shields.io/badge/Piper-local_TTS-374151)](#audio-and-narration)
[![Answer generation](https://img.shields.io/badge/Gemini-free_tier-374151)](#architecture)

[Try the demo](#quick-start) · [Run the full app](#live-setup) · [Explore the architecture](#architecture) · [Read the test reports](#verification)

</div>

## Launch films

<p align="center">
  <a href="https://cdn.jsdelivr.net/gh/huzz-bitcrafter/CampusDocs@1709ac3204cf297e7275f3d96efd2a9bc37caea5/docs/assets/videos/campusdocs_launch_16x9.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/videos/campusdocs_launch_16x9.jpg"><img src="docs/assets/videos/campusdocs_launch_16x9.webp" width="73%" alt="Full silent CampusDocs launch film. Select to watch in widescreen with sound."></picture></a>
  <a href="https://cdn.jsdelivr.net/gh/huzz-bitcrafter/CampusDocs@1709ac3204cf297e7275f3d96efd2a9bc37caea5/docs/assets/videos/campusdocs_launch_9x16.mp4"><img src="docs/assets/videos/campusdocs_launch_9x16.jpg" width="23%" alt="Watch the vertical film. A TCP answer links to page 4 of the lecture notes."></a>
</p>

<p align="center">
  <a href="https://cdn.jsdelivr.net/gh/huzz-bitcrafter/CampusDocs@1709ac3204cf297e7275f3d96efd2a9bc37caea5/docs/assets/videos/campusdocs_launch_16x9.mp4"><img src="docs/assets/brand/play-wide.svg" width="248" alt="Play widescreen film with sound, 16:9, 34 seconds"></a>
  <a href="https://cdn.jsdelivr.net/gh/huzz-bitcrafter/CampusDocs@1709ac3204cf297e7275f3d96efd2a9bc37caea5/docs/assets/videos/campusdocs_launch_9x16.mp4"><img src="docs/assets/brand/play-vertical.svg" width="248" alt="Play vertical film, 9:16, 34 seconds"></a>
</p>

<p align="center">
  <a href="https://github.com/huzz-bitcrafter/CampusDocs#top"><img src="docs/assets/brand/star.svg" width="760" alt="Star CampusDocs on GitHub. Follow this link or scan the QR code, then choose Star on the repository."></a>
</p>

<details>
<summary>Download the films and view credits</summary>

[Widescreen MP4](docs/assets/videos/campusdocs_launch_16x9.mp4?raw=true) · [Vertical MP4](docs/assets/videos/campusdocs_launch_9x16.mp4?raw=true) · [Film summary and credits](docs/assets/videos/)

</details>

**“How does TCP connect?”** A study group has twelve PDFs open. CampusDocs finds the three-way handshake in the selected notes and links the answer to page 4. Click the citation to read the passage in context.

Create a workspace for each course, upload your PDFs, and choose which files can contribute to an answer. If the selected pages lack enough evidence, CampusDocs says so. Turn a supported answer into an Audio Overview or use Studio to generate a narrated explainer.

![Course PDFs are indexed, citations open the source page, and answers can become audio or video.](docs/assets/brand/study-workflow.svg)

## Inside the app

[![Computer Networks notebook with selected sources, chat and Studio](docs/assets/screenshots/notebook.png)](docs/assets/screenshots/notebook.png)

<details>
<summary>See the workspace library and split PDF view</summary>

### Workspace library

![Course workspaces in the demo library](docs/assets/screenshots/workspaces.png)

### Check a citation

![An answer and the cited page open side by side](docs/assets/screenshots/citation.png)

</details>

*Screenshots use the built-in demo data. The launch films illustrate the same workflow.*

| Task | What CampusDocs does |
| --- | --- |
| Organize a course | Keep conversations and up to 50 PDFs per workspace. Select individual sources before each question. |
| Import notes | Extract text page by page from PDFs up to 25 MB each. Flag encrypted, empty or image-only files. |
| Check an answer | Follow numbered citations such as `[1]` to a file and page. Select text to explain, summarize or extract key points. |
| Study by ear | Dictate a question, listen to a reply or play a narrated overview of an answer or the selected PDFs. |
| Review a topic | Build an MP4 from a cited storyboard, slides and local narration. |

## Quick start

For a browser-only preview with sample courses, use Node.js 22.12+ and npm. Run these commands in PowerShell from the repository root.

```powershell
cd frontend
npm ci
$env:VITE_USE_MOCK_API = "true"
npm run dev -- --port 3000
```

Open [localhost:3000](http://localhost:3000). The demo opens the workspace library automatically. Choose **Computer Networks & TCP/IP Reference Pack** and click citation **[1]** to open page 4. The preview simulates API calls and media generation.

## Live setup

Use Python 3.11 or 3.12, PostgreSQL, a Gemini API key and the frontend tools above. Install FFmpeg for MP4 export and [configure Piper](#audio-and-narration) for narration.

### 1. Configure the backend

From the repository root, create `.env` from [the template](.env.example) if needed. Keep existing values when upgrading.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

| Root setting | Value |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string using `postgresql+psycopg://` |
| `JWT_SECRET_KEY` | A private random value of at least 32 characters. Use 48 or more. |
| `GEMINI_API_KEY` | Server-side Gemini key |
| `GEMINI_MODEL` / `GEMINI_FALLBACK_MODEL` | Use the model IDs in the template. |
| `STORAGE_DIR` / `CHROMA_PERSIST_DIR` | Persistent paths for uploads, generated media and vectors. Defaults are `data` and `data/chroma`. |
| `CORS_ORIGINS` | Include the browser origin, e.g. `http://localhost:3000`. |

### 2. Start the API

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Check [API health](http://127.0.0.1:8000/api/v1/health) for database, vector store and media availability. Allow time for the first embedding model download.

### 3. Connect the frontend

In a fresh terminal at the repository root, run the following. Stop the preview first if it is using port 3000.

```powershell
cd frontend
npm ci
$env:VITE_USE_MOCK_API = "false"
$env:VITE_API_BASE_URL = "http://127.0.0.1:8000/api/v1"
npm run dev -- --port 3000
```

Register a student account at [localhost:3000](http://localhost:3000). To persist the two frontend settings, use [frontend/.env.example](frontend/.env.example) as a guide for `frontend/.env.local`.

<details>
<summary>Optional demo data for a local development database</summary>

With the API running, review [the seeder](scripts/seed_demo_workspaces.py) and run `.\backend\.venv\Scripts\python.exe scripts\seed_demo_workspaces.py` from the repository root. It creates demo records and uploads PDFs, and can consume Gemini quota. Use a development database.

</details>

## Audio and narration

In live mode, choose **Audio Overview** on a grounded answer or open **Studio** to hear a summary of the selected PDFs. Enter an optional focus to narrow the summary. Studio validates citations before narration. If the PDFs lack evidence for your topic, try another focus or select more sources.

Choose **Narration voice** to switch between installed Piper voices. This browser remembers the choice for each account and workspace. The player waits for the authenticated WAV, then offers pause, replay and three playback speeds. If your browser blocks playback, press **Resume**. A failed recording can be retried. When an authorized script is available, you can also choose **Use browser voice**.

Demo narration and spoken replies use browser speech. Live Audio Overviews and video narration use **Piper**. The voice picker applies to Audio Overviews.

1. Install the Piper executable and a matching voice model and JSON configuration.
2. Set the following fields in the root `.env`. The sample uses `en_US-amy-medium`.
3. Run the [database upgrade](#2-start-the-api), restart the API and check [health](http://127.0.0.1:8000/api/v1/health). Recordings are reused only for the same source, voice and model version.

| Setting | Purpose |
| --- | --- |
| `TTS_PROVIDER` / `TTS_PIPER_VOICE` | `piper` and the voice name |
| `PIPER_BIN_PATH` | Path to the Piper executable |
| `PIPER_VOICE_MODEL_PATH` / `PIPER_VOICE_CONFIG_PATH` | Matching `.onnx` and `.onnx.json` files |
| `PIPER_EXTRA_VOICES` | Optional JSON map of voice IDs to absolute model paths. Each ID must match its model filename without `.onnx`. Place the corresponding `.onnx.json` alongside it. |
| `PIPER_SAMPLE_RATE_HZ` / `PIPER_TIMEOUT_SECONDS` | Sample rate and synthesis timeout, defaulting to `22050` and `60` |

For example, after installing a second model locally, a Windows configuration can include the following line in the root `.env`.

```dotenv
PIPER_EXTRA_VOICES='{"en_US-ryan-medium":"C:/Tools/piper/en_US-ryan-medium.onnx"}'
```

Models are installed separately. Review each model card for your intended use. The [Ryan medium model card](https://huggingface.co/rhasspy/piper-voices/blob/v1.0.0/en/en_US/ryan/medium/MODEL_CARD) lists the RyanSpeech dataset under CC BY-NC-SA 4.0.

## Architecture

![React, TypeScript, Vite, Tailwind CSS, Python, FastAPI, PostgreSQL, Gemini and FFmpeg](docs/assets/brand/stack.svg)

```mermaid
flowchart TD
    UI["React + TypeScript"] --> API["FastAPI • authenticated workspace"]
    API --> DB[("PostgreSQL")]
    API --> Ingest["PyMuPDF • page text and chunks"]
    Ingest --> Embed["Local MiniLM embeddings"]
    Embed --> Vector[("ChromaDB")]
    API --> Query["Retrieve from selected PDFs"]
    Query --> Vector
    Query --> Answer["Gemini • answer and citation validation"]
    Answer --> UI
    Answer --> Audio["Piper • WAV narration"]
    Audio --> Video["Pillow + FFmpeg • MP4"]
```

The index keeps each chunk's workspace, file and page. Retrieval filters candidates by workspace and selected documents. The backend checks citation references against retrieved metadata. Open the page to judge whether the passage supports the answer.

<details>
<summary>Project structure</summary>

```text
backend/
  app/api/v1/         Auth, workspaces, documents, conversations and media
  app/services/       Extraction, chunking, embedding, vector search, Gemini and RAG
    audio_service.py  Piper synthesis and Audio Overviews
    video_service.py  Storyboards, slides and MP4 encoding
  alembic/            Database migrations
  tests/              Unit, integration and security checks
frontend/
  public/             Shared launch logo and favicon
  src/api/            Live client and mock adapter
  src/components/     Dashboard, notebook, viewer, chat and media controls
scripts/              Demo seeding, POC runs and API contract checks
docs/                 Specifications, launch films, screenshots and test reports
data/                 Local runtime files, ignored by Git
```

</details>

## Verification

The badges summarize the [Phase 5 checkpoint](docs/poc/phase5_w7_w8_demo.md). These are recorded results from that build.

| Check | Recorded result |
| --- | --- |
| [Extraction and chunking](docs/poc/poc1-4_observations.md) | Text retained by page. 900-character chunks with 120-character overlap. |
| [Retrieval and isolation](docs/poc/poc3_poc5_report.md) | Top-five results spanned multiple PDFs on 2 of 3 test questions. No cross-workspace chunks in the isolation probe. |
| [Citations and refusals](docs/poc/poc4_poc6_report.md) | 7 of 7 citations validated and all 4 out-of-scope questions declined. |
| [Live study workflow](docs/poc/phase4_mvp_demo.md) | 9 of 9 steps passed, from registration through deletion. |
| [Voice and Audio Overviews](docs/poc/poc7_voice_report.md) | Piper playback and voice changes passed in Chrome, Edge and Firefox. |
| [Explainer videos](docs/poc/poc8_explainer_report.md) | Two playable MP4s from different courses, 90.65 s and 86.25 s. |
| [Regression checks](docs/poc/poc7_voice_report.md) | 61 backend tests, 53 frontend tests and 30 API contract checks passed. |

Run from the repository root after setup. The live health test uses the configured database. The contract audit starts a temporary API on port 8018 if needed and updates local audit reports.

```powershell
.\backend\.venv\Scripts\python.exe -m pytest backend -q
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
.\backend\.venv\Scripts\python.exe scripts\contract_audit.py
```

## Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Walking skeleton and extraction experiments | Complete · PRs #1–3 |
| 2 | Accounts, workspaces and ingestion | Complete · PRs #4–9 |
| 3 | Retrieval, citations and Gemini guardrails | Complete · PRs #10–19 |
| 4 | Live frontend integration | Complete · PRs #20–29 |
| 5 | Voice, audio and video | Complete · PRs #30–38 |
| 6 | Ten test suites, 20-answer citation audit, 100-page benchmark and final demo | Planned |

### Planned additions

The current release answers questions from your selected PDFs. The following work is planned, in order.

1. Integrate the selected UI libraries and MCP connectors.
2. Add Google and LinkedIn sign-in.
3. Add AI web search and let students find and collect PDFs from within a workspace when their notes lack evidence.
4. Offer general chat alongside source-grounded study sessions.
5. Verify the integrated features, complete the final benchmarks and deploy.

## Documentation

- **Product** · [Requirements](docs/specs/PRD.md) · [Interface design](docs/specs/Design.md) · [Milestones](docs/specs/Phases.md)
- **Engineering** · [Architecture](docs/specs/Architecture.md) · [Backend operations](docs/operations/CampusDocs_Backend_Operations_Guide.md) · [Implementation history](Implementation.md)
- **Verification** · [Proofs of concept](docs/poc/) · [Performance measurements](docs/poc/phase5_baseline.md) · [Demo checklist](docs/poc/phase5_w7_w8_demo.md)

### Contributing and security

Use a feature branch, Conventional Commits and a pull request to `main`. For retrieval changes, rerun the isolation, citation and refusal tests in the [engineering rules](docs/specs/Rules.md).

Keep credentials in the root `.env`. Treat all `VITE_` variables as public. Store uploads, vector data and generated media outside the public web directory. Embeddings and Piper run locally. The backend sends selected text to Gemini for generation, so use documents you have permission to share.

---

<p align="center"><a href="#launch-films">Watch the films</a> · <a href="docs/assets/videos/">Credits</a></p>
