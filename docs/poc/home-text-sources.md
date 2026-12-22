# C-03 · Home and text sources

Verified 2026-12-23 on the C-01 schema. No database migration is required.

## What changed

Home offers six entry points and preserves the searchable workspace grid, list, featured pages and archives. Creation uses the selected Space or Private. The recent list reads the owner's actual visit timestamps from `GET /api/v1/home/summary`. The dashboard also shows upcoming page deadlines and counts for the signed-in account.

Upload supports PDF, UTF-8 TXT and Markdown. Plain text and Markdown remain selectable text, including any embedded HTML. A form feed starts a logical page. Long sections break near 4,000 Unicode code points, preferring paragraph, line and word boundaries. This gives retrieval, citations and the viewer the same one-based page numbers. Downloads preserve the original bytes.

The creation cards create typed pages now. The link card stores a validated address for opening in the browser. Importing a URL for retrieval belongs to C-04. Persistent note editing, deck review, quiz generation and Canvas tools are separate milestones. Quick Studio notes remain in memory until sign-out or reload.

## Evidence

| Check | Result |
| --- | --- |
| Backend | 81 pytest checks passed, including cleanup after a failed vector batch. Verified TXT and MD upload, malformed and binary files, access boundaries, workspace counts, logical pages, citation jumps and vector deletion. |
| API | All 42 client operations matched, with no deferred endpoints. The live local audit exercised text and Markdown ingestion, page two, downloads, the PDF path, and the home summary. |
| Frontend | 78 Vitest tests passed. TypeScript and production build passed. Vite warns about the main bundle exceeding 500 kB. |
| Browser | Chrome using local FastAPI and PostgreSQL created all six page types and checked their URLs and most recent order after reload. A mixed upload preserved Unicode, displayed HTML as text, opened the second Markdown page, filtered Files and returned a byte-identical download. Home fit a 390 px viewport. |
| Retrieval | Phase 2 retrieved multiple documents on two of three first-set queries and both second-set queries. The workspace filters had zero cross-workspace results in either direction and deletion left zero vectors. |
| Answering | Phase 3 used live Gemini on the original PDF fixtures. All three in-scope queries had grounded answers, with nine verified citations and zero mismatches. All four out-of-scope questions were refused before generation. TXT and MD citation tests use real extraction, embeddings and Chroma retrieval with a controlled model response. |
| Audio | Chrome, Edge and Firefox passed both local Piper voices on the isolated audio fixture. |

## Reproduction

Follow [the isolated checks](workspace-foundation.md) with a disposable database and storage. Run the home and text integration tests and the complete test suites. Set output paths outside the checkout when running `scripts/contract_audit.py` and `scripts/run_poc_suite.py` for phases 2 and 3. The standard phase 3 run uses live model quota.

To verify in the browser, sign in and create a page with each card. Confirm that the URL and recent order survive refresh. Upload a TXT file and a Markdown file containing two sections separated by a form feed. Open Files, filter by Markdown, inspect both pages and compare a fresh download to the original. Verify that an HTML fragment is shown literally. Sign into another account and confirm that the first account’s files and visits are absent.
