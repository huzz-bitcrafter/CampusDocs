# CampusDocs Frontend

React + TypeScript + Vite + Tailwind CSS v4 frontend SPA for CampusDocs.

## Configuration

Copy `.env.example` to `.env.local` if overriding defaults:

- `VITE_API_BASE_URL` (default: `http://localhost:8000/api/v1`)
- `VITE_USE_MOCK_API` (`"true"` for isolated mock preview, `"false"` for live FastAPI server)

Backend secrets (such as LLM API keys and JWT signing keys) belong strictly in the repository root `.env` and are never configured in `frontend/`.

## Scripts

```bash
npm install
npm run dev
npm run lint
npm run build
npx tsx --test src/utils/ragLogic.test.ts
```
