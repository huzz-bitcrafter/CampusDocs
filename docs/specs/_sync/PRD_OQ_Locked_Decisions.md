# CampusDocs — PRD §10 Open Questions: Locked Decisions (#2, #3, #4)

> **Status:** RESOLVED on 11 Dec 2026 for the Phase 1–3 backend build (`W1–W5`). Zero ambiguity: each lock names the exact library, identifiers, env vars, and the fallback policy. Numbers that drift (quota limits) are pinned behind env vars so a re-pin never touches code.

---

## OQ #2 — Exact Gemini Free-Tier Model Identifier → **LOCKED**

| Role | Model ID | Env var (backend `.env`) |
| :--- | :--- | :--- |
| **Primary** — grounded RAG answers, quick-action `Explain/Summarise/Key Points` | `gemini-3.5-flash-lite` *(re-pinned 2026-12-14)* | `GEMINI_MODEL=gemini-3.5-flash-lite` |
| **Automatic fallback** — takes over on `429 RESOURCE_EXHAUSTED` / `503` after backoff, and serves auxiliary generation (Audio Overview script drafts, storyboard JSON) | `gemini-3.1-flash-lite` *(re-pinned 2026-12-14)* | `GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite` |

**Why this split:**
1. `gemini-3.5-flash-lite` *(re-pinned 2026-12-14 after legacy 2.5 Flash returned live `404 NOT_FOUND` on new keys)* gives clean citation-marker discipline and grounded-answer quality for the `POC-4` gate (20/20 audited answers target), at acceptable free-tier cost because responses are cached and context is capped (`top_k=5`, ≤4 turns — `Architecture.md §5`).
2. `gemini-3.1-flash-lite` *(fallback model re-pin 2026-12-14)* absorbs `429`/`503` bursts and non-answer workloads without stalling demos.
3. **Evidence (checked 11 Dec 2026):** the official [AI Studio rate-limits page](https://aistudio.google.com/docs/rate-limits) no longer publishes a static free-tier RPM/RPD table — it directs developers to "View your active rate limits in AI Studio". Third-party trackers report the free tier as of mid-2026: **Flash ≈ 15 RPM / 1,500 RPD** and **Flash-Lite ≈ 30 RPM** still free after the Pro free tier ended April 2026 ([usagebox, May 2026](https://usagebox.com/articles/gemini-pro-free-tier-killed-april-2026)). These numbers drift, which is exactly why the model IDs are env vars — verify live limits in AI Studio during `POC-4` (the PRD's own end-of-W1 decision gate) and record the observed RPM/RPD in `docs/poc/poc1-4_observations.md`.
4. A Gemini **3 Flash** family now exists in Google's tier tables; do **not** adopt it in W1 (fresh API shapes + unverified free-tier terms). If the mentor approves later, re-pin via `GEMINI_MODEL` — no code change.
5. Every call logs `gemini_model` to `api_usage_logs`, so fallback switches are visible in quota telemetry (`GET /usage/quota` already returns `model`).

**Never:** non-Gemini providers, local generative LLMs (`Rules.md §1.2`) — unchanged by this lock.

---

## OQ #3 — Server-Side TTS Engine for POC-8 Narration → **LOCKED**

**`piper` (offline neural TTS), default and only demo-path engine, behind `TTS_PROVIDER=piper|edge`.**

| Item | Decision |
| :--- | :--- |
| Default engine | `piper` (pip `piper-tts`; ONNX voice files, CPU-only, no API key, fully offline) |
| Voice | Any installed Piper English voice (e.g. `en_US-amy-medium`); pinned in `.env` as `TTS_PIPER_VOICE` |
| Output | Per-slide **WAV** (22.05 kHz mono) → `data/media/{wid}/{artifact_id}/audio/slide_0N.wav` → FFmpeg muxes to AAC in the MP4 (`Architecture.md §7.3` updated to `.wav`) |
| Optional quality swap | `TTS_PROVIDER=edge` (`edge-tts`) — better neural voices but needs internet and rides an unofficial Microsoft service; **never** used for the offline demo path |
| Rejected | `pyttsx3` (robotic SAPI5 quality, Windows-bound), `gTTS` (network-dependent, unofficial, no offline) |
| Unchanged | Browser `SpeechSynthesis` stays the `POC-7` / live-voice / Audio-Overview playback path — no server TTS for interactive playback (PRD Constraint 3 offline capability) |

**Why piper:** PRD Constraint 3 requires degraded/offline demo capability; piper is the only listed option that is zero-cost, keyless, deterministic, and CPU-realistic on student laptops while producing real audio files FFmpeg can mux. Browser `SpeechSynthesis` cannot be captured into an MP4, which is why a server engine is needed at all.

**Knock-on edits when applying:** `Rules.md §1.1` (media line currently says "lightweight zero-cost server TTS (selected in Phase 5)") → name `piper` (default) / `edge-tts` (optional via `TTS_PROVIDER`). `Phases.md` Memory template "TTS engine" field → `piper`.

---

## OQ #4 — Auth Transport: JWT Bearer vs HTTP-only Cookie Session → **LOCKED**

**JWT Bearer (HS256), matching the shipped frontend baseline.**

| Item | Decision |
| :--- | :--- |
| Tokens | HS256 JWTs signed with `JWT_SECRET_KEY` (≥ 48 chars, `.env` only) via `PyJWT`; passwords hashed with `passlib[bcrypt]` |
| Endpoints | `POST /auth/register` and `POST /auth/login` → `{user, access_token, refresh_token}`; `POST /auth/refresh` (body `{refresh_token}`) → new pair (refresh rotation); `POST /auth/logout` → `204` (client discards); `GET /auth/me` |
| Lifetimes | Access **60 min**, refresh **7 days**; claims `{sub, exp, iat, type: "access"\|"refresh"}` |
| Transport | `Authorization: Bearer <access_token>` on every non-auth call (exactly what `frontend/src/api/client.ts` already sends); FastAPI `OAuth2PasswordBearer` dependency |
| Failure mode | Invalid/expired → `401 AUTH_UNAUTHORIZED`; frontend redirects to `AuthPage` |
| Why not cookies | Vercel (frontend) + separate backend origin makes cross-site cookie `SameSite`/HTTPS handling pure overhead; the frontend is the frozen audited baseline and already speaks Bearer; stateless auth survives the Render/Railway/VPS backend split |
| Accepted trade-off | SPA-side token storage (XSS surface) — mitigated by short access expiry, refresh rotation, no sensitive PII in claims, and a strict CORS allowlist; documented in `Rules.md §4` |

This resolves AC-1.1's "valid JWT or HTTP-only session token" to **JWT Bearer** and keeps POC-5 workspace isolation logic untouched (ownership checks stay server-side per route).

---

## Paste-ready PRD §10 resolution (replace items 2, 3, 4)

```markdown
2. **~~Exact Gemini Free-Tier Model Identifier~~ — RESOLVED (11 Dec 2026; re-pinned 14 Dec 2026):** Primary `gemini-3.5-flash-lite` (`GEMINI_MODEL`); automatic fallback `gemini-3.1-flash-lite` on `429`/`503` after backoff and for auxiliary generation (`GEMINI_FALLBACK_MODEL`). Live calls in T12 verified `3/3` grounded answers after legacy 2.5 Flash returned `404 NOT_FOUND`; model IDs remain env vars so a future re-pin requires no code change.
3. **~~Server-Side TTS Engine for Explainer Video MP4 (POC-8)~~ — RESOLVED (11 Dec 2026):** `piper` (offline, keyless, CPU) is the locked narration engine (`TTS_PROVIDER=piper`), emitting per-slide 22.05 kHz mono WAVs that FFmpeg muxes into the MP4. `edge-tts` remains an optional quality swap via the same env var; `pyttsx3`/`gTTS` rejected. Browser `SpeechSynthesis` stays the POC-7/live playback path.
4. **~~Auth Transport Choice~~ — RESOLVED (11 Dec 2026):** JWT Bearer (HS256, `PyJWT` + `passlib[bcrypt]`). `POST /auth/register|login` return `{user, access_token, refresh_token}`; access 60 min, refresh 7 days with rotation via `POST /auth/refresh`; all protected routes use `Authorization: Bearer <token>` matching the shipped frontend client. Cookie sessions rejected (cross-origin Vercel↔backend overhead).
```

**Remaining open after this:** §10 #1 (presentation window), #5 (upload caps sign-off), #6 (similarity threshold — still empirically calibrated in POC-3/POC-6, by design).
