# CampusDocs Design System (`DESIGN.md`)

> Persistent design-token contract for **C-15** UI integration (aligned with the UI Library Details & MCP Connector List documents).
> **Rule:** Functional handlers, routes, state, and ARIA roles stay locked during visual upgrades. Animations remain **strictly last (Phase 5)** and must honor `prefers-reduced-motion`.

## 1. Color Tokens (`frontend/src/index.css`)

### Dark Mode (Pure Neutral Obsidian — Default)
| Token | Value | Role |
| :--- | :--- | :--- |
| `--bg-obsidian-canvas` | `#0E0E10` | App canvas |
| `--bg-rail` | `#141416` | Primary navigation rail |
| `--bg-island` | `#1E1F20` | Elevated panels & cards |
| `--bg-tile` | `#282A2C` | Interactive tiles & hover pills |
| `--text-primary` | `#E3E3E3` | Body copy (high contrast) |
| `--text-secondary` | `#C4C7C5` | Secondary labels |
| `--text-muted` | `#9AA0A6` | Timestamps & metadata (`> 6:1` on island) |
| `--accent-primary` | `#2563EB` | Cobalt actions |
| `--accent-sky` | `#8AB4F8` | Links & inline highlights |
| `--citation-bg` | `#283548` | Citation chip surface |
| `--citation-text` | `#93C5FD` | Citation chip ink (`> 6.5:1` WCAG AA) |

### Light Mode (Material 3 Academic)
| Token | Value | Role |
| :--- | :--- | :--- |
| `--bg-obsidian-canvas` | `#F0F3F9` | App canvas |
| `--bg-island` | `#FFFFFF` | Elevated panels & cards |
| `--bg-surface-muted` | `#F1F4F9` | Muted panels |
| `--text-primary` | `#181A20` | Body copy |
| `--text-secondary` | `#44474E` | Secondary labels |
| `--text-muted` | `#5F6570` | Metadata (`> 5.3:1` on `#F1F4F9`, WCAG AA) |
| `--accent-primary` | `#1B57D0` | Cobalt actions |
| `--citation-bg` | `#E8F0FE` | Citation chip surface |
| `--citation-text` | `#1B57D0` | Citation chip ink |

## 2. Typography & Spacing
- **Sans:** `'Plus Jakarta Sans', system-ui, -apple-system, sans-serif`
- **Mono:** `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace` (`tabular-nums` for timers/metrics/citations)
- **Radii:** Cards `12px–16px`, pills/buttons `9999px` or `8px`, citation chips `6px`.
- **Focus:** `2px solid var(--accent-primary)` with `2px` offset on all interactive controls.

## 3. C-15 Phased Upgrade Checklist
The deep improvement pass uses static primitives from `frontend/src/styles/ui-primitives.css`. Page padding scales from 16 to 40 px. Section gaps use 24 px, controls have a 40 px minimum height and 10 px corners, and panels use 16 px corners. Content is capped at 78 rem. Focus uses a visible outline with a 3 px offset. All surfaces and text resolve through the existing light/dark palette above. No new motion is introduced during the token phase.

- [x] **Phase 1 — Audit & Unslop First:** Contrast audit (`--text-muted` light, `--citation-text` dark) + `prefers-reduced-motion` safety base.
- [x] **Phase 2 — Foundation & Style Direction:** `DESIGN.md` token contract locked.
- [x] **Phase 3 — Static UI Components:** `StudyToolsDrawer` wired to C-06–C-10 live APIs with static tokens (zero premature motion wrappers).
- [x] **Phase 4 — Icons & UX Polish:** Accessible `role="tablist"`, `aria-selected`, `focus-visible` outlines, consistent Lucide icons & crisp micro-copy.
- [x] **Phase 5 (Last) — Deferred Animation & Motion:** Tasteful 160ms `transform`/`opacity` `.panel-enter` motion guarded by `prefers-reduced-motion`.

## 4. Deep UI pass

- Use the shared static controls and the eight Study library tabs. Preserve the active workspace, chat mode and source selection across panels.
- Home uses an original decorative reading stack. Canvas uses a low-contrast dot grid. The illustration is hidden in narrow containers, ignores clicks and tracks fine pointers only with motion enabled.
- Keep interaction transitions under 200 ms. Animate only transforms and opacity. Keep focus immediate. Respect reduced motion in both CSS and scripted scrolling. See the checks in [the UI audit](docs/poc/ui-deep-pass.md).
