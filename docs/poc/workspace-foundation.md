# C-01 database compatibility report

Verified 2026-12-22. The starting commit is `e5ce1ab` (Audio Overview PR #41). The single Alembic chain now advances from `47f62a7b52d9` to `8ab394f27c61`.

## What changed

One user-owned `spaces` table and 36 fields across six existing tables support the [workspace plan](../specs/workspace-gap-review.md). No endpoints, frontend behavior or project dependencies changed. The server still decides access from the authenticated owner ID. Until the next milestone the API cannot assign a space or accept a visibility change. The migration revokes direct browser-role access to the new table on PostgreSQL.

## Verification

| Check | Observed result |
| --- | --- |
| Populated upgrade, downgrade and re-upgrade | Passed on PostgreSQL 17.12 and SQLite. All eight original tables retained the sample values, including the PDF page, citations, usage log, recording path and voice cache keys. |
| Referential behavior | Removing a parent page or space preserved the child. Removing the owner deleted the space. |
| Permissions | The isolated PostgreSQL instance was configured with permissive default grants for two non-login roles. Neither role retained direct read or write privileges on `spaces`. The existing API ignored attempts to assign another user's space or publish a page. |
| Schema comparison | `alembic check` detected no pending operations against the upgraded isolated PostgreSQL database. |
| Backend | 66 tests passed with both database engines enabled, including a repeat after the configured database upgrade. |
| Frontend | 53 tests passed. TypeScript and the production build passed. Vite still warns that the main chunk exceeds 500 kB. |
| API compatibility | The previous API from `e5ce1ab` and the candidate API each passed 30/30 routes and seven live check groups against the migrated isolated PostgreSQL server. Their OpenAPI documents matched exactly. |
| Audio | Chrome, Edge and Playwright Firefox each played five authenticated WAVs. The isolated fixture uses real Piper voices with fixed language model responses and simulated microphone input. |
| Configured PostgreSQL | Compared original-column fingerprints and counts across all eight tables inside one transaction. All matched before commit. A fresh connection confirmed the new head, nine table definitions, nullability, indexes, role access and legacy defaults. |

The automated checks cover existing workflows and schema compatibility. They do not establish that unimplemented features in the gap review are ready.

## Reproduction

Use a dedicated local PostgreSQL test instance for `CAMPUSDOCS_TEST_POSTGRES_URL`. The [migration tests](../../backend/tests/integration/test_workspace_foundation.py) always run on a temporary SQLite database. With a loopback PostgreSQL test URL they also use a temporary schema inside a rolled-back transaction. They never downgrade the configured application database.

From the repository root in PowerShell, after installing dependencies, run the following. Set `DATABASE_URL` to a disposable instance for the API audit and point the storage and vector directories at test paths. The existing health tests read the root `.env` for connectivity.

```powershell
$env:CAMPUSDOCS_TEST_POSTGRES_URL = $env:DATABASE_URL
.\backend\.venv\Scripts\python.exe -m pytest backend -q
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
.\backend\.venv\Scripts\python.exe scripts/contract_audit.py --out "$env:TEMP\c01-audit.json" --openapi-out "$env:TEMP\c01-openapi.json"
```

See [POC-7](poc7_voice_report.md) for browser setup. The contract audit expects its database to have the new revision. For a fresh instance, run `.\.venv\Scripts\alembic.exe upgrade head` from `backend` before the audit.

## Rollback

The previous API can run against the new schema. If an application rollback is needed, revert the application first and leave the additive schema intact. A database downgrade to `47f62a7b52d9` removes all spaces and all 36 new fields. Back up any data written to them before considering that step. Downgrades in this verification were confined to isolated test databases.
