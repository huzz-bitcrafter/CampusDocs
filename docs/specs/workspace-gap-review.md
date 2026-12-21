# CampusDocs workspace gap review

Reviewed on 2026-12-22 against `e5ce1ab`, after [PR #41](https://github.com/huzz-bitcrafter/CampusDocs/pull/41). The element IDs refer to the supplied Paperac functional brief. This is a comparison of requested behavior with the current app. No further external research was used.

**56 elements** cover 5 working baselines, 20 partial implementations and 31 gaps. A baseline means the core behavior exists today. It can still need extensions in later milestones. A schema field alone does not count as a working feature.

## C-01 scope and compatibility

The detailed implementation order assigns data storage and audio stabilization to C-01. CRUD for Spaces, the navigation shell and page actions belong to C-02. The earlier handoff's eight-table schema is now the starting point, with the narrator migration already present. Use [the migration](../../backend/alembic/versions/8ab394f27c61_workspace_foundation.py) after `47f62a7b52d9`. See [the verification record](../poc/workspace-foundation.md).

| Area | What C-01 stores | Behavior kept in place |
| --- | --- | --- |
| Spaces | One owner, name, description, icon, open/default flags, home page, order and timestamps | No new browser access or shared membership |
| Accounts | Four fields for chat preferences, daily review goal and provider identity | Existing password login and public profile shape |
| Workspaces | Eleven fields for grouping, hierarchy, order, page type, visibility, flags, properties and dates | Existing workspaces are private, unlocked document pages with AI enabled |
| Documents | Seven fields for source type, name, URL, external ID, duration, range and metadata | Existing PDF filenames, indexed text, vectors and selections stay intact |
| Conversations and messages | Three conversation preferences and five per-turn grounding fields | The future conversation preference defaults to hybrid. Actual messages remain source-grounded. No web requests are enabled. |
| Media | Six fields for style, length, hosts, language and transcript segments | Existing voice IDs, versions, WAV paths, cache keys and explainer storyboards stay intact |

## Element review

Evidence comes from the [API handlers](../../backend/app/api/v1), [database models](../../backend/app/db/models.py), [services](../../backend/app/services), [app navigation](../../frontend/src/App.tsx), [pages](../../frontend/src/pages) and [components](../../frontend/src/components). The [contract audit](../../scripts/contract_audit.py) covers the current client routes.

| ID | Element | Current state | Remaining work | Milestone |
| --- | --- | --- | --- | --- |
| 01 | Workspace switcher | Partial | Extend the existing workspace selector to groups within an account. | 02 |
| 02 | Home navigation | Partial | Add a labeled, collapsible navigation shell to the icon rail. | 02 |
| 03 | Global search | Missing | Search authorized pages, sources and study materials beyond the home filter. | 10 |
| 04 | Notifications | Missing | Store alerts, unread state and actions. | 12 |
| 05 | Calendar link | Missing | Route to the calendar. | 11 |
| 06 | Files | Partial | Aggregate files across owned workspaces alongside the existing per-workspace manager. | 02 |
| 07 | Spaces and ordered pages | Missing | Add CRUD, membership checks, safe nesting and persisted ordering. | 02 |
| 08 | Private section | Partial | Group unassigned pages while preserving owner checks. | 02 |
| 09 | Channels | Missing | Define membership, messages, attachments and moderation. | 14 |
| 10 | Settings, help and collapse | Partial | Add navigation controls and finish quota presentation. | 02 |
| 11 | Greeting | Missing | Add an account-aware home header. | 03 |
| 12 | New page | Partial | Extend workspace creation with page types and direct navigation. | 03 |
| 13 | Upload card | Partial | Support creation from a file and plain text or Markdown ingestion. | 03 |
| 14 | Link card | Missing | Capture web or video URLs and route to ingestion. | 03–04 |
| 15 | Flashcard card | Missing | Create a deck from Home. | 03, 07 |
| 16 | Quiz card | Missing | Start quiz generation from Home. | 03, 08 |
| 17 | Canvas card | Missing | Define the initial entry point and later spatial editor. | 03, 13 |
| 18 | Recent visits | Partial | Use explicit open timestamps instead of workspace ordering. | 02–03 |
| 19 | Due soon | Missing | Aggregate deadlines across study items. | 11 |
| 20 | Home calendar | Missing | Present an event and study schedule preview. | 11 |
| 21 | Page header | Partial | Add relative edit time and hierarchy to the existing editable title. | 02 |
| 22 | Huddles | Missing | Plan real-time audio, permissions and participant state. | 14 |
| 23 | Share and publish | Missing | Implement access controls and revocable links. | 12 |
| 24 | Page menu | Partial | Extend customization with starring, locking, moving and export. | 02 |
| 25 | Sources | Partial | Extend PDF selection and deletion to independent names, types and ranges. | 04 |
| 26 | PDF handling | Baseline | Preserve indexing, viewer, selection and citation jumps when adding file types. | 04 |
| 27 | Web and note sources | Missing | Ingest permitted public text and workspace notes safely. | 04, 06 |
| 28 | YouTube | Missing | Add an embedded player and permitted transcript inputs. | 04 |
| 29 | Transcript | Missing | Store timed segments and support edits and seeking. | 04 |
| 30 | Chapters | Missing | Generate and navigate chapters with time references. | 04 |
| 31 | Auto-scroll | Missing | Sync the selected transcript segment to the player. | 04 |
| 32 | Right rail | Partial | Extend Studio tiles with switchable tools and saved outputs. | 06 |
| 33 | Grounded chat | Baseline | Retain source checks, refusal, citations and quota handling. | 05 |
| 34 | Summary | Missing | Replace local note templates with generated, cited summaries. | 06 |
| 35 | Quiz | Missing | Generate questions, run sessions, save scores and review errors. | 08 |
| 36 | Flashcards | Missing | Persist decks and review history, then schedule spaced repetition. | 07 |
| 37 | Slides | Partial | Reuse the explainer storyboard and add editable decks and presentation. | 09 |
| 38 | Pages and notes | Partial | Persist the notes currently held in React state and add editing. | 06 |
| 39 | Podcast | Partial | Piper already plays grounded WAVs. Add styles, host turns and synchronized transcripts. | 09 |
| 40 | Composer | Partial | Keep text and voice input while adding chat controls. | 05 |
| 41 | Model picker | Missing | Expose only supported Gemini models. | 05 |
| 42 | Mode switch | Missing | Distinguish grounded, web, mixed and conversational answers. | 05 |
| 43 | Source scope | Partial | Add mentions and per-question ranges to source selection. | 05 |
| 44 | Chat settings | Missing | Edit and apply response preferences. | 05 |
| 45 | Streaming and labels | Partial | Extend the current answer UI with streaming, cancellation and origin labels. | 05 |
| 46 | Quick actions | Missing | Decide which study actions belong in a floating menu. | 12 |
| 47 | Translation | Missing | Choose supported languages and translation scope. | 12 |
| 48 | Calendar view | Missing | Add month navigation and a unified event list. | 11 |
| 49 | Events | Missing | Add editing, invitations and response states. | 11–12 |
| 50 | Due dates | Missing | Connect deadlines to pages, decks and quizzes. | 11 |
| 51 | Empty states | Baseline | Extend existing components for new content types. | 03 |
| 52 | Progress states | Baseline | Reuse ingestion and media progress patterns. | 03 |
| 53 | Errors and notices | Baseline | Retain structured errors, toasts and cooldowns. | 03 |
| 54 | Keyboard shortcuts | Missing | Coordinate global and tool shortcuts with text editing. | 07, 10 |
| 55 | Pane layout | Partial | Persist the current in-memory split and collapse state. | 02 |
| 56 | Authentication | Partial | Preserve email login, then add deep-link return and provider sign-in. | 02, 12 |

## Decisions to confirm before the affected work

These details were inferred in the supplied brief. None is required to change the existing app in C-01.

- **C-02** — Confirm how switching groups within one account should work, how parent pages appear in breadcrumbs and what happens when a space contains nested pages. Do not assume multi-organization membership.
- **C-04** — Confirm single-video versus playlist scope, the permitted caption provider and manual transcript fallback, plus how auto-scroll resumes after manual scrolling. Keep web retrieval limited to accessible public material.
- **C-05** — The short prompt names three modes. The detailed brief separates General from Hybrid. Confirm that distinction and whether interrupted answers should ever be saved. Current source-only replies remain unchanged.
- **C-10 and C-11** — Confirm the search shortcut, grouping of results and whether a due-today indicator belongs on the calendar link.
- **C-12** — Confirm the available quick actions and translation languages. Provider identity fields do not turn on sign-in.
- **C-13 and C-14** — Confirm the Canvas interaction scope, channel replies and live session requirements before implementation.
- **C-15** — The authenticated reference interface was not observed directly. Use original CampusDocs interactions and request the UI library and design MCP documents only when the dedicated design stage begins.

## Next functional checkpoint

C-02 should start with owner-scoped Space creation, listing, updates and deletion. Test two accounts, reject cross-owner links and parent cycles, and preserve pages when their group is removed. Then connect the existing navigation, files list, title editing and saved layout. Verify persistence after reload and repeat the current PDF, chat and playback checks.
