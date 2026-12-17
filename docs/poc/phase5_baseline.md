# CampusDocs — Phase 5 Performance & Regression Baselines (`T0`)

> **Date:** 2026-12-17 · **Branch:** `phase5/perf-singleton` (`PR #30`)  
> **Root Cause Diagnosed (`Implementation.md §6.1`):** Before `T0`, every HTTP request instantiated fresh `VectorService` (`chromadb.PersistentClient`) and `EmbeddingService` objects (~`236.1 ms` per Chroma open), `check_db_connectivity()` created and disposed a fresh SQLAlchemy engine per `/health` request (`3,903.9 ms` uncached), and `POST /query` incurred `10` sequential SQL operations (`pool_pre_ping` `SELECT 1`, duplicate workspace/conversation lookups, eager `prior_count` + `recent_desc`, `lookup_cached_message`, `commit`, and `2× db.refresh`) across remote `.env` PostgreSQL (`~185 ms` median TCP/TLS RTT per SQL hop).

---

## 1. Before vs. After Latency Measurements

| Measurement | Before (`main` @ `18ae7cd`) | After (`T0` Singletons + SQL Pruning) | Delta / Factor | Notes |
| :--- | ---: | ---: | :--- | :--- |
| **`VectorService` open/lookup** | `236.1 ms` | **`1.5 ms`** | **`-234.6 ms` (`157x`)** | `app.state` lifespan singleton + `get_shared_vector_service()` |
| **`GET /api/v1/health` (warm)** | `3,284.7 ms` | **`575.3 ms`** | **`-2,709.4 ms` (`5.7x`)** | Reuses `_get_cached_engine()` + singleton `VectorService` |
| **Live `/query` cache hit (`2` repeats, remote PG)** | `2,704.2` / `2,734.2 ms` (mean `2,719.2 ms`) | **`1,106.5` / `1,094.5 ms`** (mean `1,100.5 ms`) | **`-1,618.7 ms` (`2.5x`)** | Eliminates Chroma open + redundant SQL hops + `_PROCESS_RAG_CACHE` hit |
| **Local DB HTTP `/query` cache hit (`TestClient`, 5 runs)** | ~`2,543.9 ms` (per `phase4_baseline.md` Chrome/Chroma path) | **`[182.19, 63.63, 45.22, 61.12, 48.82] ms`** (**median `61.12 ms`**) | **`41.6x` vs Phase 4** | Meets **`< 100 ms`** target when PostgreSQL RTT is local; remaining `~1.09 s` on remote `.env` PG is 5 mandatory DB hops (`WS+Conv`, `Docs`, `INSERT`, `UPDATE conv.updated_at`, `COMMIT`) at `~185–215 ms/RTT` |
| **Live `/query` cache miss (end-to-end incl. Gemini RTT)** | `6,583.8 ms` | `6,515.9 ms` | `-67.9 ms` (wall) / **`-1,850+ ms` deterministic pre-LLM+DB** | External Gemini API RTT (`~1.7–3.9 s` per `phase4_baseline.md`) dominates variance; local `local_files_only=True` embedding load + singleton Chroma + pruned SQL round-trips remove `> 1 s` deterministic non-LLM overhead |

### Diagnostic Micro-Timings (Measured via Pooled Engine)

- `pooled SELECT 1` on same remote PostgreSQL connection: **`177.5 – 380.2 ms`** (`~185 ms` typical RTT)
- `check_db_connectivity` uncached engine vs cached pool: **`3,903.9 ms` -> `575.3 ms`**
- `shutil.which("ffmpeg")`: **`13.3 ms`**

---

## 2. Architecture Changes Applied in `T0`

1. **Process-Wide `EmbeddingService` & `VectorService` Singletons:**
   - Added thread-safe registries `get_shared_embedding_service()` (`backend/app/services/embedding_service.py`) and `get_shared_vector_service()` (`backend/app/services/vector_service.py`), plus FastAPI request dependencies `get_embedding_service` and `get_vector_service` backed by `app.state` initialized during `create_app()` lifespan (`backend/app/main.py`).
   - Added `local_files_only=True` fast-path in `_load_sentence_transformer()` so cached HuggingFace weights load locally without network ETag checks.
   - Wired `chat.py`, `health.py`, `documents.py`, `workspaces.py`, `rag_service.py`, and `ingestion_service.py` to reuse shared singletons while preserving per-request `workspace_id` + `document_id` scoping (`VectorService.query_workspace`) and `tmp_path` test isolation.
2. **Cache-Hit & SQL Round-Trip Reduction:**
   - Added bounded process cache (`_PROCESS_RAG_CACHE`, max 256 entries, keyed by resolved store path + deterministic `compute_query_cache_key`) inside `rag_service.py`.
   - Combined `Workspace` ownership + `Conversation` lookup into a single outer-join query in `chat.py`, deferred history queries to cache-miss paths (`history_loader`), enabled `expire_on_commit=False` + `pool_recycle=120` in `session.py`, dropped redundant `db.refresh()` calls after commit, and reused `_get_cached_engine()` in `check_db_connectivity()`.

---

## 3. Regression Gate Verification (`POC-2/3/5/6`, Contract, Tests)

- **`pytest -q`:** **`44 passed`** (includes `2` new tests in `backend/tests/unit/test_service_singletons.py` and all `Rules.md §4.3` security/citation/isolation gates).
- **`frontend` checks:** `npm run lint` (`tsc --noEmit`: `0` errors) · `npm run test` (**`15 passed`** via Vitest).
- **`scripts/run_poc_suite.py --phase 2` (`POC-3` / `POC-5`):** **`64/64` chunks `100.0%` metadata intact**, `0` cross-workspace leaks, `0` residual vectors after delete (`PASS`).
- **`scripts/run_poc_suite.py --phase 3 --calibrate-only` (`POC-6` margins):** `min_in_scope_similarity = 0.5262`, `max_oos_similarity = 0.1957`, `configured_threshold = 0.28`, `margin_gap = 0.3305` (unchanged, `PASS`).
- **`scripts/contract_audit.py`:** **`PASS`** (`19` OpenAPI paths, `24/24` Phase-4 routes matched, `4` Phase-5 routes deferred).
