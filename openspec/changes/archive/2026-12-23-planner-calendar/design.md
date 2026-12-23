# Design

## Context

See proposal.md for the motivation and specs/ for the behavior. The current state that shapes the approach:

- `GET /api/plan/weeks/{monday}` (`app/api/plan.py: get_week`) builds one week. On every call it reads all activities (`activity_rows`), matches them to workouts per day and runs `daily_series` over the projected day loads. Loading 8-12 weeks this way would repeat the full scan for every week.
- `GET /api/season/{year}` gives per-week done totals and CTL, but no days or tiles. Only `SeasonCalendar.svelte` uses it.
- `routes/planner/+page.svelte` holds the week view: drag and drop through `trackPointer`, the workout dialog, push, and the event chips. Below it is the season section.
- `SeasonCalendar.svelte` holds the click-or-drag range selection for new events and the inline week plan editing. `EventDialog.svelte`, `SeasonSummary.svelte` and `lib/season.ts` (`eventsOn`, `topEvent` rank, hours <-> seconds) are reusable.

## Goals / Non-Goals

**Goals:**
- One request per batch of weeks, with the same numbers as the single-week endpoint.
- Switching the active week without a fetch, a spinner or layout jumps.
- Reuse drag and drop, the workout dialog, the event dialog and the range selection rather than rewrite them.

**Non-Goals:**
- Virtualizing the list. A single user scrolls a few dozen weeks at most, so plain DOM rows are enough.
- Dragging workouts between weeks or in compact weeks.
- Changing `GET /api/season/summary`. The bar shows fewer of its fields, and the API stays as it is.
- Changing the Dashboard's `WeekPicker`.

## Decisions

### D1. Range computation in the backend

`get_week` becomes a thin wrapper over `weeks(session, first_monday, count, today) -> list[WeekOut]`. The range function:

1. Reads workouts from `min(first_monday, today)` to the last Sunday. Workouts between today and the first Monday are needed for the projection, as today.
2. Calls `activity_rows` once and groups the rows by day.
3. Matches per day, exactly as now.
4. Runs one `daily_series(projected_day_loads(...), first_monday, last_sunday)` and slices it into weeks.

Because the series runs from the same history, each slice equals a single-week call. The spec scenario "Same as single weeks" tests that.

- `GET /api/plan/weeks?from=&count=&today=` returns `list[WeekOut]`. It rejects `count` outside 1-12 and a `from` that is not a Monday with 422.
- `GET /api/plan/weeks/{monday}` stays and calls the range function with `count=1`. It is used to refresh one week after an edit.
- Push state per week stays one small query per week (`_week_rows`). With at most 12 weeks per batch, that is fine.

Alternative: a separate light "summary" endpoint for compact weeks and the full one only for the active week. Rejected: compact weeks need tiles anyway, and having the same data for both modes is what makes switching instant (D4).

### D2. New fields on `WeekOut`

- `number`: the ISO week (`monday.isocalendar().week`).
- `plan`: `WeekPlanIn | None`, from one `WeekPlan` query over the range.
- `done.distance_m`: `float | None`.
- `sports: list[SportTotals]` with `family`, `done_s`, `distance_m`, `load` and `planned_s`. Done values come from the week's activities, planned values from the effective durations of its workouts. Families with no time at all are left out. The list is ordered by `done_s + planned_s`, descending, so the sport bar and the sport rows read largest first.

Distance follows the existing `ActivityRow.distance_m`. A family whose activities have no distance gets `None`, so indoor-only weeks show no "0 km".

### D3. Remove the year API

Delete `get_season`, `SeasonWeek`, `SeasonOut` and `Done`, together with their tests. Keep `_planned_by_week` and `_loads`, which the summary still uses. In the frontend, delete `getSeason`, the `Season` types, `SeasonCalendar.svelte` and its tests. `topEvent` and `eventsOn` stay in `lib/season.ts`: the ribbon order reuses `rank`.

### D4. Frontend structure: one data shape, two densities

```
routes/planner/+page.svelte    week list state, loading, URL, dialogs, drag
  lib/SummaryBar.svelte        reshaped SeasonSummary (D8)
  lib/WeekRow.svelte           one week: header + event lane + 7 days
    lib/WeekHeader.svelte      button; compact and full content (D6)
    lib/EventLane.svelte       ribbons + click/drag range selection (D7)
    day cells                  compact tiles, or the existing full tiles
```

- The page keeps `weeks: PlanWeek[]` (sorted, contiguous), `events: SeasonEvent[]` for the loaded range, and `active: string` (a Monday).
- `WeekRow` gets `active` as a prop. A compact and an active row render from the same `PlanWeek`, so switching changes only which branch shows. There is no request.
- Drag and drop stays in the page and only ever targets the active row's day sections. `overAt` queries `section.day` inside the active row's element only, which gives "Drop on another week refused" for free.

### D5. URL and history

The active week lives in `?week=`. Activating a week calls `goto(..., { replaceState: true, reset: false })`, so header clicks do not fill the history and the page never jumps to the top (`reset: false` is SvelteKit's replacement for `noScroll` and `keepFocus`).

On load, a valid `?week=` sets `active`, and the list starts one week before it. A missing or invalid value means the current week. `?year=` is no longer read.

### D6. Expand and collapse animation

Every element that exists only in the active mode sits inside a wrapper:

```css
.more { display: grid; grid-template-rows: 0fr; opacity: 0;
        transition: grid-template-rows 200ms ease-out, opacity 150ms; }
.active .more { grid-template-rows: 1fr; opacity: 1; }
.more > * { overflow: hidden; min-height: 0; }
```

These elements are: in the header, the sport rows, the bars, CTL/ATL/TSB, the week plan and Push; in day headers, form; in tiles, the name, profile and status; the `+ Add` controls; and the empty-week hint.

Elements shared by both modes are the same nodes: icon, time and load in tiles, number, dates and totals in the header. The browser therefore animates only heights, and nothing is unmounted and remounted. The old and new rows animate at the same moment because both depend on one `active` value.

Keeping the pressed header in place ("Header stays in place"):
1. Before the switch, record the header's `getBoundingClientRect().top`.
2. Run a `requestAnimationFrame` loop for the duration of the transition. It corrects `window.scrollY` by how far the header has moved. The collapsing week above shrinks smoothly, so the correction is smooth too.
3. After the transition, if the active row's bottom is below the viewport, `scrollBy({ top, behavior: 'smooth' })`. The scroll is capped so the header stays in view.

`@media (prefers-reduced-motion: reduce)` sets the transitions to `none`, and step 2 then becomes a single correction.

Alternative: the View Transitions API with `view-transition-name` per tile. Rejected: it morphs snapshots, which is fragile with the drag layer and many tiles, and it gives no help with keeping the header in place.

### D7. Event lane and ribbons

- **Desktop.** The lane is one 7-column grid row above the days, with the same column template as the days. Each ribbon is placed with `grid-column: start / end + 1` in that single row, semi-transparent and ordered longest first, so the shortest is drawn on top (equal length: races first). Every day not covered by a ribbon keeps a grey placeholder cell; there is no hover hint.
- **Range selection.** It moves from `SeasonCalendar.down/trackPointer` into `EventLane`: pointer down on a lane cell, track to the cell under the pointer within the same week, open `EventDialog` with the sorted range on release. A click is a zero-length drag. A press on a ribbon starts a range once the pointer leaves its day (the day comes from the pointer's x, since ribbons cover the cells); released without moving it opens the edit. One outline spans the whole range.
- **Phone.** Ribbons become `::before`-style bars on the left of each day row. Each covered day row gets one bar per event, side by side in the same order. The name is shown on the first covered day of that week. The weekday and date label in compact and active day rows is a button that opens `EventDialog` for that day.
- After a save or delete, refetch `GET /season/events` for the loaded range and the summary.

### D8. Summary bar

`SeasonSummary.svelte` becomes `SummaryBar.svelte`: a `flex-wrap` group of badge widgets to the right of the page title (the same `h1` as Dashboard and Activities): the next race with days to go (and the next A race), Fitness with its change, Form with its change and Completion. With no race ahead a plain "No race planned" badge shows, with no link (adding events happens in the lane). The bar is not sticky, so the active week's header has the space.

### D9. Loading and refreshing

- **Initial load.** `listPlanWeeks(startMonday, 6)`, where the start is the week before the active week. Events for the same range.
- **Down.** An `IntersectionObserver` on a sentinel after the last row, with `rootMargin: 600px`, loads 4 more weeks. A `loading` flag prevents parallel calls.
- **Up.** "Load earlier weeks" fetches the 4 weeks before the first row. Before inserting them, record `document.documentElement.scrollHeight`; after the DOM update (`tick()`), add the difference to `scrollY`. `overflow-anchor` is not relied on, because Safari does not support it.
- **After an edit.** After saving a workout, a drop, a push or a week plan, refetch the active week through the single endpoint. A workout edit also changes the projection of every later week, so afterwards refetch every loaded week after it in batches of up to 12, replacing them in place. Compact headers show no form, so this costs no visible flicker.
- **Week plan saves.** These go through the existing `PUT /api/season/weeks/{monday}`. Inline editing moves from `SeasonCalendar` into `WeekHeader`.

### D10. Layout at 1100 px and below

- **From 1100 px.** Each row is `grid-template-columns: 15rem repeat(7, minmax(0, 1fr))`, with the header and the lane plus days as a subgrid of the 7 columns. All rows share that template, so the columns line up ("Same columns in every week").
- **Below 1100 px.** Each row is a single column: the header, then 7 day rows of `grid-template-columns: 4.5rem 1fr` (label, tiles). Compact day rows put their tiles inline (`flex-wrap`). Active day rows stack full tiles.
- Drag and drop is mouse-only on phones today and stays that way. The dialog's date field moves workouts there.

## Risks / Trade-offs

- **[Risk]** Refetching every later week after an edit grows with the number of loaded weeks. → Batches of 12 in one request each. A single user rarely loads more than about 20 weeks, so this means 1-2 requests.
- **[Risk]** The scroll correction loop could fight the user scrolling during the 200 ms switch. → It stops on the first `wheel` or `touchmove` event.
- **[Risk]** Grid-row height transitions can stutter with many tiles in one week. → Only two rows animate at a time, and the other rows just move. Verified manually in the dev stack (manual scenarios in tasks).
- **[Trade-off]** Compact tiles open dialogs and links but cannot be dragged. Planning still happens in the active week, while a compact week can be read and fixed quickly.
- **[Trade-off]** The summary bar drops this week's load and the upcoming events list, which the active header and the ribbons now show.

## Migration Plan

There is no data migration. Deploy as usual. The removed `GET /api/season/{year}` has no other client, so rollback is the previous release.

### D11. Layout polish

- Compact days have one fixed height on desktop (two stacked tiles plus the day number, `--ct-h` per tile); on a phone it is a minimum, so a ribbon name can add a line. A day with more than two tiles shows the two longest and a "+N" marker.
- On desktop the header spans the lane row and the day row (`grid-template-rows: auto 1fr`), so its height is lane plus days and the extra height goes to the days.
- Focus and target use a small generic `OptionPicker` (listbox, arrow keys, Escape). The week plan API no longer has a note; the DB column stays.
- Clearing focus and target deletes the week plan row, including any old note.
