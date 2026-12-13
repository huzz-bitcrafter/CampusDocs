# CampusDocs — Phase 4 Live Integration Verification Log (`T1–T7`)

> **Environment:** Backend `uvicorn app.main:app --port 8000` · Frontend Vite `http://localhost:3000` (`VITE_USE_MOCK_API="false"`, `VITE_API_BASE_URL="http://localhost:8000/api/v1"`)  
> **Database / Vectors:** Live PostgreSQL (`alembic` head `cece6c217eb6`) + ChromaDB (`campusdocs_chunks`) + Gemini (`gemini-3.5-flash-lite` / `gemini-3.1-flash-lite`)

---

## T1 — Live Env & CORS Preflight Verification (`phase4/live-env`, PR #21)

- **`frontend/.env.local` created** (`VITE_USE_MOCK_API="false"`, `VITE_API_BASE_URL="http://localhost:8000/api/v1"`), gitignored via `frontend/.gitignore:7:.env*`.
- **Effective backend `CORS_ORIGINS`:** `['http://localhost:3000', 'http://localhost:5173']`.
- **Live HTTP Exchange (`http://localhost:8000/api/v1/health`):**
  - `OPTIONS /api/v1/health` (`Origin: http://localhost:3000`, `Access-Control-Request-Method: GET`, `Access-Control-Request-Headers: authorization,content-type`) → **`200 OK`**
    - `access-control-allow-origin: http://localhost:3000`
    - `access-control-allow-credentials: true`
    - `access-control-allow-methods: DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT, QUERY`
  - `OPTIONS /api/v1/health` (`Origin: http://localhost:5173`, `Access-Control-Request-Method: GET`) → **`200 OK`** (`access-control-allow-origin: http://localhost:5173`)
  - `GET /api/v1/health` (`Origin: http://localhost:3000`) → **`200 OK`** (`access-control-allow-origin: http://localhost:3000`), payload:
    ```json
    {
      "status": "ok",
      "db": "connected",
      "chroma": "connected",
      "ffmpeg": "available",
      "gemini_configured": true,
      "mode": "live"
    }
    ```
