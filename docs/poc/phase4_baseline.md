# CampusDocs — Phase 4 Performance & Regression Baselines (`T8`, Guide Table 4)

> **Date:** 2026-12-14  
> **Hardware / Environment:** Windows laptop CPU-only (`all-MiniLM-L6-v2` 384-d SentenceTransformer, `900/120` char chunking, `batch_size=32`) · Local FastAPI (`uvicorn`) · PostgreSQL · ChromaDB (`hnsw:space=cosine`) · Gemini Free Tier (`gemini-3.5-flash-lite`)

---

## 1. Document Upload → `ready` Indexing Latency & Chunk Counts (`Guide Table 4`)

Measured end-to-end across live HTTP `POST /api/v1/workspaces/{wid}/documents` + polling to terminal status (`0.15s` poll interval, disposable W6 workspace):

| Document | File Size (KB) | Pages | Chunks (`900/120`) | Terminal Status | Upload → Terminal (ms) | Notes |
| :--- | ---: | ---: | ---: | :--- | ---: | :--- |
| `ECE401_Communication_Microprocessors.pdf` | `2.26` | `2` | `2` | `ready` | `9,048.4` | Multi-section ECE formula notes |
| `Lecture06_CongestionControl.pdf` | `5.32` | `6` | `6` | `ready` | `8,231.4` | CS302 congestion control lecture |
| `Unit3_TCP.pdf` | `7.77` | `8` | `9` | `ready` | `10,784.8` | CS302 TCP handshake/Reno/Tahoe |
| `CampusDocs_Development_Roadmap_Guide.pdf` | `1,048.39` | `15` | `42` | `ready` | `12,939.2` | Within `<= 30s` PRD target |
| `encrypted_sample.pdf` | `340.48` | `0` | `0` | `failed` (`PDF_ENCRYPTED`) | `5,735.4` | Fast-failed before embedding |
| `scan_no_text.pdf` | `8,172.94` | `0` | `0` | `failed` (`PDF_SCANNED_NO_TEXT`) | `5,835.1` | Fast-failed before embedding |

> **PRD Target Check (`PRD.md`):** `12.9s` for a `1.05 MB` / `15p` (`42`-chunk) PDF via live HTTP upload + polling compares well below the `<= 30s` workspace indexing budget. *(Note: end-to-end HTTP polling on small PDFs also includes per-request `chromadb.PersistentClient` setup and FastAPI BackgroundTask scheduling overhead.)*

---

## 2. Embeddings Throughput (`all-MiniLM-L6-v2`, 384-d, Batch 32)

| Benchmark Run | Chunks | Elapsed (ms) | Throughput (chunks/sec) | Latency (ms/chunk) |
| :--- | ---: | ---: | ---: | ---: |
| Standalone CPU benchmark (`t8_demo_and_baselines.py` after warmup) | `42` | `3,151.94` | **`13.33`** | **`75.05`** |
| Isolated `POC-3/5` pipeline (`scripts/run_poc_suite.py --phase 2`, `Roadmap` + `Progress`) | `58` | `7,513.75` (`embed_ms`) | `7.72` | `129.55` |
| Isolated `POC-3/5` pipeline (`dbms_unit2` + `dbms_unit4`) | `6` | `199.82` (`embed_ms`) | `30.03` | `33.30` |

---

## 3. End-to-End RAG Query Latency (`Cache Miss` vs. `Cache Hit` vs. `Refusal`)

| Path | Endpoint / Runner | Measured Latency (ms) | LLM Model / Path | Notes |
| :--- | :--- | ---: | :--- | :--- |
| **Live API Multi-Doc Query (Cache Miss)** | `POST /api/v1/.../query` (`t8_demo_and_baselines.py`) | **`5,426.3`** | `gemini-3.5-flash-lite` | Retrieval + Gemini API RTT (`~426 ms` over `5s` PRD `[ASSUMPTION]`) |
| **Live API Repeat Query (Cache Hit)** | `POST /api/v1/.../query` (`t8_demo_and_baselines.py`) | **`2,543.9`** | `messages` cache (`0` Gemini tokens) | `2.1x` speedup; dominated by per-request `chromadb.PersistentClient` creation before cache lookup |
| **Isolated Service Multi-Doc RAG (POC-4)** | `scripts/run_poc_suite.py --phase 3` (`3` queries) | `1,718` – `3,898` LLM (`4,095.6` E2E) | `gemini-3.5-flash-lite` | Mean Gemini call `2,490.7 ms` |
| **Out-of-Scope Precheck Refusal (POC-6)** | `scripts/run_poc_suite.py --phase 3` (`4` queries) | **`59.98` – `78.37`** | `precheck-bypass` (`0` Gemini calls) | `best_similarity <= 0.1957` (`< 0.28`) |

> **Baseline Finding (Target Tuning Opportunity):** Live `/query` cache hits currently take `~2.54s` because `RagService` instantiates `VectorService` (`chromadb.PersistentClient`) per HTTP request before reading PostgreSQL's `messages.query_cache_key` cache. Caching a process-wide `VectorService` / `EmbeddingService` dependency singleton in FastAPI (deferred as a clean optimization for Phase 5/6) will drop cache hits to `< 100 ms` and trim ~1–2s off cache-miss `/query` latency cleanly under `5s`.

---

## 4. Phase 4 Regression Gate Summary (`T8` Close-Out)

- **`scripts/run_poc_suite.py --phase 2` (`POC-3` / `POC-5`):** `64/64` chunks `100%` metadata intact; `0` cross-workspace leaks; `0` residual vectors after delete.
- **`scripts/run_poc_suite.py --phase 3` (`POC-4` / `POC-6`):** `3/3` grounded answers (`9/9` verified citations, `0` fabricated mismatches); `4/4` (`100.0%`) explicit OOS refusals (`min_in_scope = 0.5262`, `max_oos = 0.1957`, `margin_gap = 0.3305`).
- **`scripts/contract_audit.py`:** `PASS` (`19` OpenAPI paths, `24/24` Phase-4 client routes matched, `4` Phase-5 routes gracefully guarded).
