# Design

## Context

Pages fetch in `onMount` / `$effect` and render each region behind `{#if data}`. Nothing is shown until data arrives, then the region pops in and pushes the regions below. Shared surfaces already exist (`Card`, `MetricCard`, `ActivityTile`, `WeekActivityTile`) and colors come only from `tokens.css`. The new Stats and Health screens (changes `stats-page`, `health-page`) will reuse whatever this change adds.

## Goals / Non-Goals

**Goals:**
- One primitive and one animation, reused everywhere.
- A placeholder occupies the same box as its content, so nothing shifts when data arrives.

**Non-Goals:**
- No loading-delay logic (show only after N ms) and no fade-in transitions.
- No skeletons for user actions (save, push, sync): they keep their busy buttons.
- No service-worker or caching changes to make loads faster.

## Decisions

### D1. `lib/ui/Skeleton.svelte`: one block, sized by props
Props `w` and `h` (CSS lengths, default `100%` and `1em`) and `radius` (default `var(--radius)`), rendered as an `aria-hidden` `<span class="skeleton">` with `display: block`. A text line uses `h="1lh"`-like token heights so it matches the text it stands for. The region that waits sets `aria-busy="true"`.
*Alternative:* a skeleton variant per component (`MetricCardSkeleton`, ...). Rejected: many files that duplicate layout.

### D2. Shimmer in `tokens.css`
Tokens `--skeleton` (`var(--surface-2)`) and `--skeleton-shine` (a slightly lighter surface tone), and one `@keyframes skeleton-shimmer` moving a linear-gradient over 1.4 s. `@media (prefers-reduced-motion: reduce)` sets `animation: none`. Only token colors, per docs/engineering.md.

### D3. Shells render at once, values are placeholders
Each card is rendered right away with its frame and heading. Only the parts that need data (values, chart area, rows) render `Skeleton` while their data is `undefined`. The frame and the heading never move, and the box keeps its size because the chart area already has a fixed height. Lists render a fixed number of placeholder tiles (6 on Activities, 3 when loading more) built from `Card` and `Skeleton` lines in the tile's height.
*Alternative:* a full-page skeleton that is swapped for the page. Rejected: it duplicates the layout, and sections that load at different times (detail vs streams) could not each resolve on their own.

### D4. Each region tracks its own state
`undefined` = loading, a value = loaded, failed flag = error message in place of the placeholder (existing `Message`). On the activity detail the detail and the streams resolve separately (scenario "Charts load after the detail"). Planner weeks: the active week shows 7 day-tile placeholders and the rows below show compact placeholders. Load more and "Load earlier weeks" keep the weeks on screen and add placeholders only where new rows will land.

### D5. Tests
Component and page tests stub `fetch` with a promise that is resolved by hand. They assert `.skeleton` inside the region (and `aria-busy`) before resolving, and the content with no `.skeleton` after resolving. A rejected fetch shows the error message and no `.skeleton`. The reduced-motion rule is checked by reading `tokens.css` in `tokens.test.ts` (the existing pattern). Nothing shifting when content arrives is verified by hand at 390 px and desktop width (manual).

## Risks / Trade-offs

- [A placeholder whose size differs from the content still shifts the layout] → placeholders reuse the content's container and fixed heights; manual check in the last task group.
- [Very fast loads flash a placeholder for one frame] → accepted: data comes from a local server, and a flash in place is calmer than a pop-in.
