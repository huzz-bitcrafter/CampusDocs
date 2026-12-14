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

---

## T2 — Live Auth Flow Verification (`phase4/auth-live`, PR #22)

Verified end-to-end in live Chrome via `chrome-devtools` on `http://localhost:3000/` against `uvicorn` `:8000` (`t2_auth_941723@campus.edu`):

| Case | Observed HTTP Trace | `localStorage` (`campusdocs_access_token`) | Observed UI State |
| :--- | :--- | :--- | :--- |
| Clean live `AuthPage` | `GET /api/v1/auth/me` → `401` | `null` | Displays `http://localhost:8000/api/v1`; mock Demo Student button hidden (`0` JS crashes) |
| Register → auto-login | `POST /api/v1/auth/register` → `201`; `GET /workspaces` → `200`; `POST /workspaces` → `201` | Present (`269` chars, JWT) | Transitioned to `WorkspacesHomePage` with starter workspace `General Coursework`; badge `T2 Auth Student` |
| Page reload persistence | `GET /auth/me` → `200`; `GET /workspaces` → `200`; `GET /usage/quota` → `200` | Retained (`269` chars) | Remained signed in cleanly on `WorkspacesHomePage` |
| Logout & duplicate email | `POST /auth/logout` → `204`; `POST /auth/register` → `409` (`AUTH_EMAIL_EXISTS`) | Cleared (`null`) | Returned to `AuthPage`; `[role="alert"]` rendered `"An account with this email already exists."` |
| Wrong password login | `POST /auth/login` → `401` (`AUTH_UNAUTHORIZED`) | `null` | `[role="alert"]` rendered `"Invalid email or password."` |
| Expired/invalid JWT reload | `GET /api/v1/auth/me` → `401` (`AUTH_UNAUTHORIZED`) | Auto-cleared to `null` | Clean redirect to `AuthPage`; `0` uncaught JS/React exceptions |
