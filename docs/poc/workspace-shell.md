# C-02 · Spaces, pages and Files

Verified on 2026-12-22 against the C-01 schema. No migration was needed.

## User-visible behavior

- Group pages in Spaces, keep ungrouped pages in Private, and find starred pages in the sidebar. Reorder using the menu or drag and drop. Moving a parent moves its entire subtree. Removing a space keeps its pages in Private. Deleting a page removes that page's content and moves surviving children to the top level.
- The page menu supports title and properties changes, due dates in local time, star, lock, move, duplicate, Markdown export and delete. Duplication creates an empty sibling with the same page settings. Existing uploads, conversations and media stay with the original. A locked page permits reading, export, starring and unlocking. Turning off AI blocks new generations.
- Files searches the signed-in user's sources by file or page name. Choose the upload page, filter by UTC day, type or processing state, sort, open in the viewer, download or delete. The demo can download original uploads from the current browser session. Live downloads use bearer authorization.
- Open `/learn/{id}` or `/files` directly. Sign-in restores the requested page only if it belongs to the account. A production static host must serve the SPA entry point for these paths and keep API paths separate. Panel preferences are local to user and page. Profile and daily review goal persist server-side.
- Search outside Files, calendar and notifications are reserved for later milestones. This change uses the existing styles.

## Verification

| Exercise | Result |
| --- | --- |
| Backend pytest with disposable loopback PostgreSQL migration cases and SQLite | 74 passed |
| Frontend Vitest | 71 passed |
| TypeScript and production build | Passed. Vite reports a JavaScript chunk above 500 kB. |
| API audit on local PostgreSQL, FastAPI and Chroma | 41/41 client checks matched, zero deferred |
| Live Chrome production build with local test account | Login to page, create space and page, star, set due date and tags, lock, hard reload, unlock, move to Private, export, duplicate and delete passed. Files search, byte-identical PDF download, viewer, back navigation and deletion passed. |
| Real Piper playback with fixture model answers | Chrome, Edge and Firefox passed with Amy and Ryan, including authenticated downloads and hard reload in both study views. |
| Component browser checks | Sidebar tested with keyboard, drag and mobile drawer in Chrome and Firefox. Scoped axe checks found no violations. Chrome mock layout checks included 320–1500 px widths. |

The test runs used disposable data. The browser audio fixture substitutes the model response while exercising real Piper synthesis. These results do not cover third-party sign-in, public hosting, or a full accessibility audit.

## Reproduce

Use the commands in the [foundation report](workspace-foundation.md) with the current branch. Set the application storage and database to disposable targets before running the contract audit. Run [the audio probe](../../scripts/check_audio_browser.py) for each browser. For manual regression, upload a PDF in one page, create a page in a separate space, star it, lock it and reload its URL. Verify that edits are blocked until unlocked, then use Files to open the original PDF and return with browser Back. Sign in to another account and verify the first page and file are inaccessible.
