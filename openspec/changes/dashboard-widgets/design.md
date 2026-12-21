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

### D8. Level columns and a fixed calendar grid
The calendar always renders 6 week rows (`monthMondays` returns 6 Mondays), so its height never changes between months. The `.widgets` grid keeps the default `align-items: stretch`. `.left` becomes a flex column, and the week card gets `flex: 1`, so it fills down to the calendar's bottom edge. The week's rows stay top-aligned inside it, so a short week leaves empty space at the bottom of the card, not a shorter card. Below 768 px the cards return to their natural height.

### D9. Week sport groups (`form.ts`)
`weekGroup(sportKey, sports)` returns one of `all_run` (keys `run`, `trail_run`), `all_ride` (any sport of family `ride`), `orienteering`, `padel`, `disc_golf` or `other`. `GROUPS` holds the label and color token of each group:
- All run: `--sport-run`
- All ride: `--sport-ride`
- Orienteering: a new `--sport-orienteering` token (a pink, distinct from every other sport color)
- Padel: `--sport-racket`
- Disc golf: `--sport-target`
- Other: `--sport-other`

`groupTotals(week, sports)` sums the API's per-sport time, distance and load into groups, sorted by load. A group's distance is null when no member had one. It replaces `familyLoads` for the bar. `familyOf` stays, because the calendar and Last activity dots use family colors. No backend change is needed.
*Alternative:* group on the server. It is a pure presentation choice, so it stays in the client.

### D10. Recent weeks only
`WeekPicker` gets `count = 5`: the current week and 4 earlier ones. The previous arrow is disabled when the shown week is the oldest entry.

### D11. Calendar header and dots
Header: `[month label][prev][next] .......... [Today]`. Today is a ghost `Button`, disabled when today's month is already shown. The today cell's outline uses `--primary`. Dots grow from 6 px to 8 px, and the "+n" text stays.

### D12. Last activity track thumbnail
When the last activity's sport has GPS (`Sport.has_gps`), the page calls `getStreams(id)` and the card receives the `lat`/`lng` channels. A pure helper `trackPath(lat, lng, w, h)` in `src/lib/streams.ts` drops null samples and downsamples to about 200 points. It projects with an equirectangular projection scaled by `cos(mean lat)`, fits the result into the box with its aspect ratio kept, and returns an SVG path `d`. The card renders a 96x64 `<svg>` on its right with that path in the family color, with no fill and no map. A fetch failure, or fewer than 2 points, renders no thumbnail.

### D13. Vertically centered sport markers
The family dots in Last activity and the week rows sit in `inline-flex; align-items: center` rows, or use `vertical-align: middle` with a line-height-matched box, so they center on the text's x-height instead of its baseline.

### D14. Sport catalog split (migration 0010)
The migration inserts the `mtb_ride` (MTB ride, ride, GPS), `gravel_ride` (Gravel ride, ride, GPS) and `yoga` (Yoga, gym, indoor, no GPS) sports and renames `ride` to "Road ride". It then runs `UPDATE sport_mapping SET sport_key=<new> WHERE source='intervals.icu' AND external_type=<type> AND sport_key=<old default>` for `MountainBikeRide`/`ride`, `GravelRide`/`ride` and `Yoga`/`mobility`. Activities resolve their sport through the mapping at read time, so existing activities follow, and overrides in `activity_annotation` win as before. The downgrade reverses the mappings and deletes the sports, failing if a planned workout or override references them.

### D15. Sport icons (`src/lib/ui/SportIcon.svelte`)
The icon paths approved by the user (the scratchpad proposal) move into a `SPORT_ICONS` record keyed by sport key, with `ride` using the road bike glyph. `SportIcon` takes `key` and `size` (default 16), renders the same stroke style as `Icon`, and falls back to `other`. The color comes from `currentColor`, so callers set `color: var(--sport-<family>)`. Last activity shows the dot, then the icon, then the name. The activity page will reuse it in a later change.

### D16. Recovery summary
`GET /api/wellness/recovery?today=YYYY-MM-DD` reads `wellness_daily` from `today-59` to `today` and returns `{hrv_7d, hrv_mean_60d, hrv_sd_60d, rhr_7d, rhr_mean_60d, sleep: {date, seconds, score} | null}`. It uses a population SD and the minimum counts from the spec, with a pure function in `app/domain/recovery.py` tested on plain lists. `WellnessDay.sleep_score` already exists. The client `hrvStatus()` and `rhrTone()` live in `form.ts`, next to `changeTone`.
*Not used:* other Garmin metrics. The wellness fields from intervals.icu are hrv, restingHR, sleepSecs, sleepScore, sleepQuality, steps and floorsClimbed. There is no VO2max, stress, body battery or readiness, so the card uses only what exists.

### D17. Recovery card placement
`Recovery.svelte` is the first card in `.left`. It has three rows, each with a label on the left and a value plus a muted secondary value on the right, using the same row grid as the week card. The week card keeps `flex: 1`, so the left column stays level with the calendar.

### D18. Round 3 polish
- Calendar month label: `min-width: 9.5em` plus `white-space: nowrap`, so the label is as wide as the longest month ("September 2027") and the arrows stay still.
- Single entry icon: `calendarDays` gives each dot its sport key. A cell with exactly one dot renders `SportIcon` (12 px, the dot's family color) after the dot.
- Sleep score: `sleepTone(score)` in `form.ts` returns `--success` for 80 or more, `--warning` for 60 to 79 and `--danger` below 60. The bands are those Garmin uses: Excellent or Good, Fair, Poor.
- Form tiles: the value goes from `--text-xl` to 2.25rem, and the change with "vs 7d" from `--text-sm` to `--text-md`. The 11rem tile column stays, and the change still wraps under the value when it does not fit.

## Risks / Trade-offs

- [Up to 6 requests per month view] They are local, small and parallel. A dedicated calendar endpoint can replace them later without UI changes. `calendarDays` already isolates the shape.
- [The week view endpoint also computes projected form, which the calendar does not need] The extra cost is negligible for one user.
- [Removed wellness from the main page hides HRV/sleep until the Health page exists] The user accepted this trade-off.
