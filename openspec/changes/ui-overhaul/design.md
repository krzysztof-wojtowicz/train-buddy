# Design

## Context

See proposal.md for motivation. Facts that shape the approach:

- `GET /api/plan/weeks?from=<monday>&count=3&today=` already returns `load`, `ctl`, `atl`, `tsb` and `projected` per day, planned load included. Three weeks from the current Monday always cover today + 14 days, even on a Sunday.
- `/api/load/daily` counts done load only, the plan API adds today's open workouts to today. The two may differ for today.
- `Segmented.svelte` already has the sliding marker (`--l`/`--r` measured from the active button, the trailing edge delayed).
- In `WeeklyTable`, zone cells need about 71 px for `12:34:56` (14 px mono, 8.4 px a digit, 4 px padding) but get at least 54 px, and Z1's gap is a margin inside its track, so its cell is narrower than the others.
- `goal.type` is a plain string column, so a new type needs no migration.

## Goals / Non-Goals

**Goals:** reuse existing endpoints and helpers; every task group leaves the app working and all gates green.

**Non-Goals:** no new dependency, no chart library change, no backdrop outside the Dashboard, no change to the Planner.

## Decisions

### D1. Navigation: one component, one DOM
New `lib/Nav.svelte`, used by `+layout.svelte`. One `<nav aria-label="Main">` inside the shared `Card` style holds: links Dashboard, Planner, Activities; a `.more` group with Stats, Health, Settings; a Menu button. CSS decides the form; there is no second copy for the phone.

- From 768 px: `position: fixed`, inset `--space-2`, width `--nav-width: 3.5rem`, column; `.more` is `display: contents`, Settings has `margin-top: auto`, Menu is hidden. `main` gets `margin-left: calc(var(--nav-width) + var(--space-2))` and padding `--space-3`.
- Below 768 px: fixed at the bottom with inset `--space-2` plus `env(safe-area-inset-bottom)` (add `viewport-fit=cover` to `app.html`). `.more` is a row above the main row, expanded with `grid-template-rows: 0fr -> 1fr` (250 ms) and a short fade of its icons. `main` keeps bottom padding of `--bar-height` + the inset + `--space-4`.
- `phone` comes from `matchMedia('(max-width: 767px)')` with a change listener; without `matchMedia` it is false. `.more` is `inert` when `phone && !open`. Menu has `aria-expanded` and `aria-controls`.
- Each link has `aria-label` and `title`, icon size 22, target at least 44 x 44 px.

Alternative: separate sidebar and bar components. Rejected: two lists to keep in step.

### D2. Sliding marker
In `Nav`, one absolutely positioned `.thumb` with `--l --t --r --b`, measured with `offsetLeft/offsetTop` of the active element relative to the nav, as in `Segmented` (same `ready`, `dir`, `snap` logic and `ResizeObserver`). Forward delays the left/top edges by 80 ms, back the right/bottom edges; 160 ms each. On the phone, a page inside `.more` puts the marker on Menu. Copy the small logic; do not generalize `Segmented`, whose options are buttons in one row.

### D3. Icons
`Icon.svelte` gets an optional `size` (default 16). Paths, same stroke style:

- `dashboard`: four rounded tiles: `M4.5 3.5h5a1 1 0 011 1v7a1 1 0 01-1 1h-5a1 1 0 01-1-1v-7a1 1 0 011-1zM14.5 3.5h5a1 1 0 011 1v3a1 1 0 01-1 1h-5a1 1 0 01-1-1v-3a1 1 0 011-1zM14.5 11.5h5a1 1 0 011 1v7a1 1 0 01-1 1h-5a1 1 0 01-1-1v-7a1 1 0 011-1zM4.5 15.5h5a1 1 0 011 1v3a1 1 0 01-1 1h-5a1 1 0 01-1-1v-3a1 1 0 011-1z`
- `health`: heart with pulse: `M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0016.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 002 8.5c0 2.3 1.5 4 3 5.5l7 7zM3.2 12h6.3l.5-1 2 4.5 2-7 1.5 3.5h5.3`
- `planner`: `M6 5h12a2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2zM4 10h16M9 3v4M15 3v4`
- `menu`: `M4 7h16M4 12h16M4 17h16`

`stats`, `activities` and `settings` stay.

### D4. Form widget and projection
New `lib/FormWidget.svelte`, one `Card` with the tiles row, a one-line readout, then `FitnessChart`. Props: `days: LoadDay[]` (past, ends today) and `projection: PlanDay[]` (days after today, at most 14).

- The page loads `listPlanWeeks(mondayOf(now), 3, today)` once and shares it with Next workout (D7). Its failure leaves both empty and never sets `failed`. Add `load` to the `PlanDay` type.
- `FitnessChart` gets `projection` and `onhover(date | null)`. x runs over past + projected days. The three solid series are null after today; three more series with `dash: [6, 5]` and the same colors are null before today and start at **today's done values**, so the lines join and the tiles match the chart's end. Load bars stay past only.
- `legend: { show: false }`; height 200 px. The uPlot `setCursor` hook reports the date in the plot's own data at `u.cursor.idx` (during a range zoom it still holds the previous range), null when the pointer has left. Both edges move on a range change, and all ranges end on the same day, so `zoomTo` works unchanged. A projection that arrives later goes through the same data effect.
- The tiles come from `const all = [...days, ...projection]` and the hovered date (default: today, also when the date is unknown). `weekAgo`/`weekChange` take the last entry of their list, so call them with `all.slice(0, i + 1)`.
- The readout ("Wed 16 Dec", `Load 84` or `Planned load 60`) keeps its height without hover and then shows today. Tile values have a fixed minimum width; the change and zone lines keep their space when empty. Italics for projected values, as in the Planner.

Alternative: extend `/api/load/daily` into the future. Rejected: it would duplicate the plan API's projection.

### D5. Compact calendar
`MonthCalendar` loads its 6 weeks with one `listPlanWeeks(first, 6, today)` and `listSeasonEvents(first, last)`; an events failure only drops the ribbons. Each week is a `position: relative` row of 7 cells (min height about 2.25 rem) with a ribbon lane at its bottom. The link is an empty `<a>` stretched over the row (`inset: 0`, `aria-label="Week of 14 Dec"`, href `/planner?week=<monday>`), a sibling of the cells, so dots and ribbons keep their own accessible names. Cells and ribbons have `pointer-events: none`.

Ribbons reuse `ribbons()` and `eventShade()` from `lib/season.ts`: 4 px bars placed by `grid-column: start / end + 1` in one lane, in the returned order, `role="img"` with `aria-label` = event name. `Cell.href` and its tests go away.

### D6. Dashboard columns
Two flex columns in a grid, in DOM order `left` = FormWidget, Recovery, `.pair` (Last activity, Next workout), week card; `right` = calendar, Goals. From 1024 px: `grid-template-columns: minmax(0, 2fr) minmax(17rem, 1fr)`; below, one column. `.pair` has two equal columns from 768 px. Independent columns avoid gaps when heights differ; the week card's `flex: 1` goes away. `GoalsCard` is one column at every width.

### D7. Last activity and Next workout
- The list API returns the effective `rpe` and `feel` from `effective_feedback`, which `list_activities` already calls. `ActivityTile` gets an optional `feedback` flag, set only by `LastActivity`: it passes `rpe`/`feel` to `ActivityMeta`, or shows the muted text "RPE and feel not set". The Activities screen is unchanged.
- `lib/NextWorkout.svelte` takes `workout: WeekWorkout | null` and `sports`. The page picks the first with `status === 'planned'` and `date >= today` from the three weeks, in API order. A `Card` with `href` to the Planner week; same visual structure as `ActivityTile` (label, icon and name, date, `ActivityMeta`, `WorkoutProfile` from `estimate.segments`). While the plan loads it shows `TileSkeleton`.

### D8. Race goals
Backend `_rules`: `other` has no target, `race` may have one, the rest need one. `_current` already returns None for unknown types, so start, current and progress stay null. Update the `target_value` description in `mcp/write.py` ("race: finish time in seconds, optional") and the `ReadGoal` docstring.

Frontend `lib/goals.ts`: `TYPE_LABELS.race = 'Race'` before Other, no unit. `parseTarget` for race accepts only `^\d{1,2}:[0-5]\d:[0-5]\d$`, so "1:45" cannot be read as 105 seconds by accident; an empty target is valid for race. `formatValue` gives `h:mm:ss` (reuse `hms` from `stats.ts`). `valueText` for race is the target alone.

### D9. Goal rows and dialog
A row has a fixed grid of four lines: name + status, value, meta, and an 8 px bar slot (`1lh 1lh 1lh auto` with a fixed minimum for the last). Empty lines keep their space. Name and meta: one line, ellipsis, `title`. For a race the last line holds the time left as text instead of the meta line; the slot is one text line high in every row, with the bar centered in it.

The dialog is a two-column grid from 480 px: Type | Target, family (pace only, full width), Name (full width), Deadline | Linked event, Status. The unit is an absolutely positioned muted span inside the input wrapper with matching right padding and `pointer-events: none`; number spinners are hidden. "Now ..." sits under the input and is left out for race. Picking an event sets `f.deadline = f.until = event.start_date`; "No event" changes nothing.

### D10. Weekly table
Column tracks, in order: Week `2.9rem`, Units `2.4rem`, Feel `minmax(3rem, 1fr)`, Plan `2.9rem`, Time `minmax(3.2rem, 1fr)`, Share `minmax(3rem, 1fr)`, Dist `minmax(4.4rem, 1fr)`, Ascent `minmax(3.8rem, 1fr)`, an empty spacer cell `0.75rem`, then `repeat(7, minmax(4.6rem, 1.4fr))`. The spacer replaces the `.z1` margin, so all zone cells are equal. The group time column's header is "Time" for every group and its `data-col` is `time`. `planText` is `done/planned`; `complianceTone` gets the share of workouts (`compliancePct` uses the counts), so the color matches the shown numbers. The phone row uses the same text.

### D11. Heatmap
`/api/load/daily` gains `moving_time_s` (sum over the day's non-hidden activities, already in `_loads`). `lib/ActivityHeatmap.svelte` loads `getLoadDaily(addDays(monday, -364), today)` itself on mount (at most 371 days, the limit is 400), apart from the page's range effect, and is placed above the range sections, also in the empty state.

Pure helper `heatLevel(seconds)` in `lib/stats.ts`: 0 -> 0, <= 2700 -> 1, <= 5400 -> 2, <= 9000 -> 3, else 4. Colors: level 0 `--surface-2`, others `color-mix(in srgb, var(--primary) 30/53/76/100%, var(--surface-2))`. A grid of 53 week columns (`minmax(11px, 1fr)`, square cells, 3 px gap); each column is one `<a>` to the Planner week. Month label on the first column whose Monday falls in a new month. Scrolls in its card, set to the right end after render.

Fixed steps, not quartiles: a color keeps its meaning over time.

### D12. Backdrop
In the Dashboard page, `<div class="backdrop" aria-hidden="true">`: fixed, `inset: 0`, `z-index: -1`, `overflow: hidden`, `pointer-events: none`, with three large radial gradients (`--primary`, `--accent`, `--chart-4` at 14% or less into transparent) as pseudo-elements or spans that move by `transform` only, 40-60 s, alternate. No `filter` or `backdrop-filter`: the gradients are already soft, and blur is costly on phones.

`Card` uses `background: var(--card-bg, var(--surface))`. `tokens.css` sets `:root:has(.backdrop) { --card-bg: color-mix(in srgb, var(--surface) 78%, transparent) }`, so all cards and the navigation follow while the Dashboard is shown, and popovers and dialogs stay opaque. Below 768 px the navigation keeps an opaque `--surface`: content scrolls under it and would show through the icons. A test computes the contrast of `--muted` on the composed color.

`docs/engineering.md` forbids decorative elements; add the exception "the Dashboard backdrop (trial)".

## Risks / Trade-offs

- [Icon-only menu entries are harder to learn] → tooltip and accessible name; the user asked for icons only.
- [An unplanned second week makes fitness look like it falls] → specified behaviour: the projection shows the plan as it is.
- [Touch has no hover] → uPlot follows a tap; the tiles show that day until the next tap elsewhere.
- [happy-dom has no layout, so widths and heights cannot be tested] → tests check structure, classes and helpers; real sizes are checked in a browser in group 9.
- [Small models change more than asked] → groups are small, name their files, and list the scenarios they own.

## Migration Plan

Deploy as usual; no data migration. Rollback: the previous image; `race` goals created meanwhile would fail its response validation, so delete them first.
