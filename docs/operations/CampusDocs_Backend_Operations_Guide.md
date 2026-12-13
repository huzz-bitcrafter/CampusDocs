# CampusDocs — Backend Operations Guide

> **Audience:** you — experienced with Supabase's visual backend (table editor, SQL editor, auth dashboard, storage buckets), new to owning a Python + PostgreSQL backend directly.
> **Promise:** everything Supabase did for you invisibly has a concrete equivalent here. Each section shows the Supabase habit you already have, the CampusDocs equivalent, and the exact commands.
> **Where this lives:** keep it at `docs/operations/CampusDocs_Backend_Operations_Guide.md` in the repo (Antigravity Prompt 1 places it there).

---

## 1. The mental model: what Supabase did for you

Supabase bundled five services behind one dashboard. CampusDocs splits the same five jobs into pieces you own, with better visibility into each:

| Supabase did… | In CampusDocs that is… | Your tool |
|---|---|---|
| **Table Editor** (click to create tables/columns) | SQLAlchemy models + **Alembic migrations** | a code edit + 2 commands (§4) |
| **SQL Editor** (run queries) | `psql` / DBeaver SQL editor / Supabase SQL editor if you use Option A | §3 |
| **Auth** (users, magic links, JWT) | `users` table + `/api/v1/auth/*` endpoints + JWT issued by FastAPI | §6 |
| **Row Level Security** (policies per user) | `workspace.user_id == current_user.id` checks in **every** backend route + the mandatory `workspace_id` filter in ChromaDB (POC-5) | §6.3 |
| **Storage** (buckets for files) | the private `data/` folder on disk, streamed only through authenticated endpoints | §7 |
| Dashboard logs | `uvicorn` console output + `api_usage_logs` table | §3, §5 |

The key shift: in Supabase you *described* the schema in a web UI and it materialized. Here the **schema lives in code** (`backend/app/db/models.py`), and Alembic turns code changes into database changes — reproducibly, on any machine, with history. That is the single most important habit to learn, and §4 teaches it with one worked example.

> **Do you still get a visual dashboard?** Yes — three ways: (A) if you chose Supabase-as-Postgres (Manual Step M3, Option A), the Supabase **Table Editor and SQL Editor keep working exactly as before** against CampusDocs' tables; (B) **DBeaver** (free, recommended) gives you a Supabase-like grid for any Postgres (§3.1); (C) **pgAdmin 4** ships with local PostgreSQL installs.

## 2. Before you operate: the three things that must be true

1. `.env` exists with `DATABASE_URL`, `JWT_SECRET_KEY`, `GEMINI_API_KEY` (Manual Step M3).
2. The schema has been applied: `alembic upgrade head` ran at least once (Antigravity Prompt 2, Step 0).
3. The backend can boot: `uvicorn app.main:app --reload --port 8000` and `http://localhost:8000/api/v1/health` returns `"db": "connected"`.

All commands below assume, from the repo root:

```powershell
cd backend
.\.venv\Scripts\activate        # or call .\.venv\Scripts\python.exe directly
```

## 3. Looking at your data (the part you miss from Supabase)

### 3.1 DBeaver — closest thing to the Supabase Table Editor (recommended)

1. Download the Community Edition: https://dbeaver.io/download/ → Windows installer.
2. **Database → New Connection → PostgreSQL.**
3. Paste your `DATABASE_URL` details: Host, Port `5432`, Database, User, Password (take them from your `.env` value — everything between `@` and the final `/` is host:port, the trailing name is the database). If you used Supabase Option A, this is the same host/port/user Supabase showed you under Connect.
4. Test Connection → Finish. Your tables appear under `Databases → <db> → Schemas → public → Tables`.
5. Double-click any table → **Data** tab = the Supabase grid: edit cells, add rows, filter. (Edits here bypass the app's validation — fine for inspection and manual fixes, but prefer the app/API for anything a student would do, per §5.)

### 3.2 psql — the terminal habit (30-second version)

```powershell
# connect — local install (will prompt for password)
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -d campusdocs
# or Supabase/Neon: paste the connection string WITHOUT the +psycopg part (psql speaks plain libpq)
psql "postgresql://postgres.<project-ref>:<PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres"

\dt                                   -- list tables          (like the sidebar in Supabase)
\d+ workspaces                        -- table columns/types  (like clicking a table's Structure)
SELECT name, subject_code, created_at FROM workspaces ORDER BY created_at DESC;
\q                                    -- quit
```

> Note: fields like `doc_count` and `max_docs` are **computed by the API**, not stored — don't expect them as columns. The real columns are listed in §4.

### 3.3 If you kept Supabase as the host (Option A)

The Supabase dashboard works unchanged: **Table Editor** shows `users`, `workspaces`, `documents`, `document_pages`, `conversations`, `messages`, `media_artifacts`, `api_usage_logs` after the first migration; **SQL Editor** runs any query from §5; **Database → Backups** gives you point-in-time restores for free. You are simply no longer using Supabase Auth/Edge Functions/Storage — FastAPI owns those jobs.

## 4. Tables = Alembic (replacing the Table Editor)

### 4.1 The eight tables and what they store (Architecture.md §7.1)

| Table | Key columns | Purpose |
|---|---|---|
| `users` | `id` UUID, `email` (unique), `full_name`, `password_hash`, timestamps | accounts (JWT identity) |
| `workspaces` | `id`, `user_id` FK cascade, `name`, `subject_code`, `description` + customization (`icon`, `cover_image_url`, `use_custom_summary`, `custom_summary`, …) | the subject-isolation boundary |
| `documents` | `id`, `workspace_id` FK cascade, `original_filename`, `stored_path`, `sha256_hash`, `file_size_bytes`, `page_count`, `status`, `error_code`, `is_selected` | ingestion lifecycle |
| `document_pages` | `id`, `document_id` FK cascade, `page_number` (unique per doc), `cleaned_text`, `quality_flag` | page-preserving extraction (POC-1) |
| `conversations` | `id`, `workspace_id` FK, `user_id`, `title` | chat threads |
| `messages` | `id`, `conversation_id` FK, `role`, `input_mode`, `content`, `citations_json`, `insufficient_evidence`, `query_cache_key`, token counts | grounded Q&A history |
| `media_artifacts` | `id`, `workspace_id` FK, `message_id` nullable FK, `artifact_type`, `status`, `storyboard_json`, `file_path`, `duration_seconds` | audio overviews + explainer videos |
| `api_usage_logs` | `id`, `user_id` FK, `endpoint`, `gemini_model`, `status_code`, `prompt_tokens`, `completion_tokens`, `latency_ms` | free-tier telemetry & quota |

Vector data is **not** in Postgres — it lives in ChromaDB (`campusdocs_chunks`, §8).

### 4.2 How a schema change flows (the habit that replaces "click New column")

```text
edit backend/app/db/models.py  →  alembic revision --autogenerate  →  review the generated file
                              →  alembic upgrade head              →  see it in DBeaver/Supabase
```

### 4.3 Worked example: add an `emoji` column to workspaces

1. Edit `backend/app/db/models.py` — find the `Workspace` model class and add:
   ```python
   emoji: Mapped[str | None] = mapped_column(Text, nullable=True)
   ```
2. Generate the migration (Alembic **diffs your models against the real DB**):
   ```powershell
   alembic revision --autogenerate -m "add emoji to workspaces"
   ```
3. **Open the generated file** in `backend/alembic/versions/` — it should contain exactly one `op.add_column(...)` for `workspaces.emoji`. Autogenerate is a draft, not gospel: delete anything unrelated it may have picked up.
4. Apply it:
   ```powershell
   alembic upgrade head
   ```
5. Confirm in DBeaver/Supabase Table Editor: the column exists. Restart `uvicorn` if it is running (SQLAlchemy models are loaded at boot).
6. **This is exactly the flow Antigravity must use** — per the spec sync rule, the agent edits models + generates a reviewed migration on its feature branch; you never need to click-create a column again.

### 4.4 Adding a whole table (same pattern) & going back

```powershell
alembic revision --autogenerate -m "add study_plans table"   # after editing models.py
alembic upgrade head
alembic downgrade -1          # undo the LAST migration (rare, but it's your undo button)
alembic history               # the schema changelog, newest first
alembic current               # which revision the DB is at now
```

Rules of thumb: one migration per feature branch; never edit a migration that has already been applied on another machine — generate a new one; keep `upgrade head` green before starting any new task.

## 5. Managing data (SQL recipes + the golden rule)

**Golden rule:** the API is the front door for *user-generated* data (it validates, hashes, scopes, and keeps ChromaDB/`data/` consistent). SQL is for inspection, analytics, and rare surgical fixes. Editing rows blindly in the grid can desync Postgres from ChromaDB or `data/` — when in doubt, delete via the app (it cleans vectors and files too).

Useful queries (run in DBeaver/Supabase SQL Editor/psql):

```sql
-- workspace overview
SELECT w.name, w.subject_code, count(d.id) AS docs,
       sum(d.page_count) AS pages
FROM workspaces w LEFT JOIN documents d ON d.workspace_id = w.id
GROUP BY w.id ORDER BY w.created_at;

-- ingestion health: anything stuck or failed?
SELECT original_filename, status, error_code, error_message, created_at
FROM documents ORDER BY created_at DESC LIMIT 20;

-- recent grounded answers and their citation counts
SELECT m.created_at, c.title, m.role, left(m.content, 80) AS content,
       jsonb_array_length(m.citations_json) AS citations, m.insufficient_evidence
FROM messages m JOIN conversations c ON c.id = m.conversation_id
ORDER BY m.created_at DESC LIMIT 20;

-- Gemini free-tier usage today
SELECT endpoint, gemini_model, status_code, count(*), sum(prompt_tokens) AS prompt_toks
FROM api_usage_logs WHERE created_at::date = current_date
GROUP BY endpoint, gemini_model, status_code;
```

Find a user's id (for scoping fixes): `SELECT id, email FROM users;` — then use it in `WHERE workspace_id = '…'` style fixes.

## 6. Users & access (replacing the Supabase Auth dashboard)

### 6.1 Two layers, clearly separated

- **App users** = rows in `users`. Created through the app: register via the UI, or directly:
  ```powershell
  # from the repo root, backend venv active
  $body = '{"email":"ananya@example.edu","full_name":"Ananya","password":"Str0ngPass!23"}'
  Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/v1/auth/register -ContentType "application/json" -Body $body
  ```
  There is **no Supabase-style auth dashboard to manage** — the `users` table in DBeaver *is* your auth dashboard (list users, see `created_at`, never touch `password_hash` by hand — see 6.2 for resets).
- **Database roles** = PostgreSQL's own `postgres` user (owner) and, optionally, a least-privilege app role. For local development, using `postgres` is normal. If you want hygiene later:
  ```sql
  CREATE ROLE campusdocs_app LOGIN PASSWORD '<generated-password>';
  GRANT ALL ON SCHEMA public TO campusdocs_app;   -- simplest sufficient grant for this app
  ```
  then point `DATABASE_URL` at that user. Supabase's `anon`/`authenticated`/`service_role` trio does not exist here because PostgREST isn't in the stack — authorization happens in FastAPI code, which is stricter and testable.

### 6.2 Resetting a password by hand (no email service in the MVP)

1. Generate a hash with the backend's own hasher (keeps formats consistent):
   ```powershell
   .\.venv\Scripts\python.exe -c "from pwdlib import PasswordHash; print(PasswordHash.recommended().hash('NewStr0ngPass!23'))"
   ```
2. Update the row:
   ```sql
   UPDATE users SET password_hash = '<pasted hash>', updated_at = now() WHERE email = 'ananya@example.edu';
   ```
3. The user logs in with the new password. (Antigravity can wrap steps 1–2 into `scripts/manage_user.py` if you ask for it.)

### 6.3 The "Row Level Security" story — what actually protects data

Supabase RLS enforced policies inside the database. CampusDocs enforces ownership **in the API layer and the vector layer**, which is stronger for this design and unit-testable:

- every route resolves `workspace.user_id == current_user.id` or returns `403 WORKSPACE_FORBIDDEN` (Rules.md §3.2);
- every ChromaDB query goes through `VectorService.query_workspace(...)`, which injects `workspace_id` into the `where` filter — a bug can never leak another workspace's chunks (that's POC-5, and its test suite runs on every merge);
- files are never served by a static folder — only through authenticated streaming endpoints.

Practical consequence for you: **there are no policies to author in SQL.** The thing to check when something "leaks" is the route ownership check and the vector filter — both covered by `backend/tests/`.

## 7. Files & storage (replacing Storage buckets)

| Supabase bucket habit | CampusDocs equivalent |
|---|---|
| bucket root | `data/` (gitignored) |
| `pdfs` bucket | `data/uploads/{workspace_id}/{document_id}.pdf` |
| `media` bucket | `data/media/{workspace_id}/{artifact_id}/…` (slides, narration audio, MP4) + cover images |
| public URL | **there are none** — streams come from authenticated endpoints (`GET …/documents/{did}/file`, `GET …/media/{aid}/download`, `GET …/media?asset=cover`); the frontend's browser links append `?access_token=` automatically |
| storage browser | File Explorer at `CampusDocs\data\` — folder-per-workspace, UUID filenames |

Backup = copy the folder. Restore = copy it back. Disk full = `data/chroma/` and `data/media/` grow with usage; check sizes before long demos:
`Get-ChildItem data -Recurse | Measure-Object Length -Sum`.

## 8. ChromaDB — the "vector table" (no Supabase equivalent)

Postgres stores *facts*; ChromaDB stores *meaning* (384-d embeddings of PDF chunks) for semantic retrieval. Inspect it from the backend venv:

```powershell
.\.venv\Scripts\python.exe -c `
  "import chromadb; c=chromadb.PersistentClient('data/chroma'); col=c.get_collection('campusdocs_chunks'); print('chunks:', col.count()); print(col.get(limit=3, include=['metadatas'])['metadatas'])"
```

Each metadata record shows `workspace_id, document_id, file_name, page_number, chunk_id, chunk_index, char_start, char_end` — the fields every citation is built from. Full nuke-and-rebuild (safe: everything is re-derivable from the PDFs): stop uvicorn → delete `data/chroma/` → for each workspace's documents, re-run ingestion from the Documents Manager (or ask Antigravity for a reindex script).

## 9. Backups & resets

```powershell
# dump (works for any host — local, Supabase, Neon)
pg_dump --format=custom --file campusdocs_$(Get-Date -Format yyyyMMdd).dump "$env:DATABASE_URL"
# restore into a fresh database
pg_restore --dbname="<target DATABASE_URL>" --format=custom campusdocs_20261214.dump
```

(Supabase/Neon users also get dashboard-managed backups for free.) **Full local reset** (the "start clean before a demo" button):

```powershell
alembic downgrade base          # drop all schema
alembic upgrade head            # recreate empty schema
Remove-Item -Recurse -Force ..\data\uploads\*, ..\data\media\*, ..\data\chroma\*   # clear files/vectors
```

Then re-register users and re-upload PDFs. Do it once before the final rehearsal so the demo runs on known data.

## 10. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `can't open file 'psql': ...` | psql not on PATH (local install only) | use `& "C:\Program Files\PostgreSQL\17\bin\psql.exe"` |
| `password authentication failed for user "postgres"` | wrong password in `DATABASE_URL` | fix `.env`; local option: reset via pgAdmin → server properties |
| `connection refused` / timeout (Supabase direct host) | home ISP has no IPv6 | use the **Session pooler** string (Manual Step M3, Option A) |
| `relation "users" does not exist` | migrations not applied | `alembic upgrade head` |
| `sqlalchemy.exc.NoSuchModuleError: 'postgresql+psycopg'` | URL scheme wrong | scheme must be `postgresql+psycopg://` (psycopg3) |
| backend boots but `health` shows `db: mock` | `DATABASE_URL` missing/unreadable | check `.env` is at repo root and keys are present (never print values) |
| upload 413 / 422 with `FILE_TOO_LARGE` / `PDF_ENCRYPTED` | validation working as designed | intended behavior (Rules.md §3.3) — not a bug |
| Chroma returns another workspace's chunk (should never happen) | someone bypassed `VectorService` | stop, tell Antigravity — POC-5 tests must fail loudly if this regresses |

## 11. Daily-driver cheat sheet

```powershell
# start of a working session
cd backend; .\.venv\Scripts\activate
alembic upgrade head
uvicorn app.main:app --reload --port 8000      # terminal 1
cd frontend; npm run dev                        # terminal 2

# check the system in one line
Invoke-RestMethod http://localhost:8000/api/v1/health

# schema changes
alembic revision --autogenerate -m "..." ; alembic upgrade head

# tests before pushing anything
.\.venv\Scripts\python.exe -m pytest -v
cd frontend; npm run lint; npm run test          # test goes green after Prompt 2 task T11 (vitest migration)

# end of session — let Antigravity update Memory.md and push its branches
```

---

*Companion documents: `docs/operations/CampusDocs_Verification_Report.md` (what was verified and why) · `docs/specs/Rules.md` (binding rules) · `docs/specs/Architecture.md` §7 (schema authority). If this guide and Architecture.md ever disagree, Architecture.md §7 wins and this guide gets a fix commit.*
