# Design

## Context

See proposal.md (Why). The Dashboard (`src/routes/+page.svelte`) loads the daily series for the picked range, one week via `getLoadWeeks(sunday, 1)` and the sport catalog. It renders the form tiles beside `FitnessChart`, a row of three `MetricCard`s and the week card with `WeekPicker`. Relevant existing pieces:
- `GET /api/activities?limit=1` returns the newest activity (ordered by start time descending) with name, sport, distance, moving time and load.
- `GET /api/plan/weeks/{monday}?today=` returns seven days, each with planned workouts (status, fulfilling activity) and unplanned activities. Matching and status are already defined in training-plan.
- `weekly_totals` in `app/domain/load.py` sums `(day, sport, moving_s, load)` rows that come from `activity_rows` in `app/api/load.py`. Activities have a nullable `distance_m`.
- `familyOf` and `FAMILIES` in `form.ts` give the family color token for a sport, and the planner already links to `/planner?week=<monday>`.

## Goals / Non-Goals

**Goals:**
- Reuse existing endpoints wherever they already carry the data. Add one additive field (distance) to the weekly totals.
- The Calendar and Last activity cards look like the week card: same card chrome, tokens only, minimal text.

**Non-Goals:**
- A Health page. The wellness components stay in the code, unused.
- Showing workout details, load or form inside calendar cells.
- New backend endpoints.

## Decisions

### D1. Layout
```
header:  h1 Dashboard ............................ [6w|3m|1y]
overview: [tiles 11rem] [fitness chart]            (unchanged)
>=768:   .widgets grid: minmax(0,1fr) minmax(0,1fr)
         left:  Last activity card, week card (stacked, gap --space-3)
         right: Calendar card
<768:    one column: Last activity, week card, Calendar
```
A two-column grid with a left wrapper `div` keeps the DOM order equal to the phone order without `order` tricks. Both tracks are `minmax(0, 1fr)` so they refit on resize, as in dashboard-polish D13.

### D2. Wellness removal
The page stops importing `MetricCard` and `METRICS`. The files stay. Page tests for the removed requirements (Wellness trends, Latest wellness value) move to a component test of `MetricCard` that renders it directly. They lose their `spec:` tag, because the requirement is gone. `charts.svelte.test.ts` keeps its `WellnessChart` cases. `getLoadDaily` still returns the wellness fields.
*Alternative:* delete the components. The user chose to keep them for a Health page.

### D3. Week distance in the API
`activity_rows` gains `distance_m: float | None`. The rows passed to `weekly_totals` become `(day, sport, moving_s, load, distance_m)`. A sport total holds `distance_m: float | None`, which stays `None` until an activity with a distance adds to it. The week total is the sum of the non-null sport distances, or `None` when all are null. `WeekOut` and `SportOut` gain `distance_m: float | None`. Other `activity_rows` users ignore the new field.
*Alternative:* sum the distances on the client from `/activities` (paging and duplicate sport logic).

### D4. Week card rows
Each sport row is: family marker, sport name, then three right-aligned columns in this order: time, distance, load. The total row uses the same columns. Distance uses `formatDistance` and shows "–" when null. Columns use `tabular-nums` and fixed min-widths, so values line up across rows.

### D5. Last activity card (`src/lib/LastActivity.svelte`)
Props: `activity: ActivitySummary | null` and `sports`. The page loads it once with `listActivities({ limit: 1 })`. The card is one `<a href="/activities/<id>">` containing: a header line "Last activity", then the family dot and name (single line, ellipsis), then a muted meta line with the local date (`formatLocalStart` without time, or a day label), moving time, distance (omitted when null) and load. With no activity the card does not render. The empty state already covers a database without activities. Hover and focus use the existing link and focus tokens.

### D6. Calendar (`src/lib/MonthCalendar.svelte`)
- State: `month` (first day of the shown month, ISO), defaulting to today's month. Arrows step one month. Next month and previous month are always allowed, because plans exist in the future.
- Grid: from `mondayOf(first of month)` to the Sunday of the last week of the month, so 4 to 6 rows of 7 cells. Weekday header M T W T F S S. Days outside the month get a `.out` class (dimmed). Today gets `.today` (accent ring or underline, tokens only).
- Data: for each shown Monday, `getPlanWeek(monday, today)` in parallel (`Promise.all`). A month change discards stale responses with a request counter, the same pattern as `pickWeek`. On failure the card shows a short `Message` and keeps the grid.
- Entries per day: every activity (unplanned, plus the fulfilling activity of `done`/`modified` workouts) is a filled dot. Workouts with status `planned` are an outlined dot. `skipped` is a muted outlined dot. Dot color is `var(--sport-<family>)` via `familyOf`. Each dot gets `title`/`aria-label` with the entry name. At most 3 dots per cell. Beyond that the cell shows "+n".
- Links: a cell whose only dot is one activity (unplanned, or the fulfilling activity of a `done`/`modified` workout) is an `<a>` to `/activities/<id>`. Any other non-empty cell links to `/planner?week=<monday>`. An empty cell is plain text.
- A pure helper `calendarDays(weeks: PlanWeek[], month, today)` in `src/lib/calendar.ts` turns the API weeks into cells `{ date, inMonth, today, dots[], href | null }`. Unit tests target it, and the component stays thin.

### D7. Month helpers
`locale.ts` gains `monthStart(iso)`, `addMonths(iso, n)` and `monthLabel(iso)` ("December 2026"). They are UTC-safe, like the existing `addDays`.

## Risks / Trade-offs

- [Up to 6 requests per month view] They are local, small and parallel. A dedicated calendar endpoint can replace them later without UI changes. `calendarDays` already isolates the shape.
- [The week view endpoint also computes projected form, which the calendar does not need] The extra cost is negligible for one user.
- [Removed wellness from the main page hides HRV/sleep until the Health page exists] The user accepted this trade-off.
