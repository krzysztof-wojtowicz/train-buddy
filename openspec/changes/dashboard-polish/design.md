# Design

## Context

See proposal.md (Why). The Dashboard (`src/routes/+page.svelte`) loads the daily series for the picked range (`getLoadDaily`), 8 weeks (`getLoadWeeks(today, 8)`) and the sport catalog. `GET /api/load/weeks?until=&count=` already returns any number of weeks ending at any date, so one week needs no backend change. The charts are uPlot instances created in an `$effect` and destroyed and rebuilt whenever their data changes. Their shared look lives in `src/lib/chart-style.ts`. `Segmented.svelte` marks the selected button with a background and is also used for activity feel and RPE, which are clearable.

The dark hover dots are a bug. `cursor().points.fill` returns `u.series[i].stroke`, but uPlot replaces `stroke` with a function during init, so the dot's CSS background gets a function instead of a color.

Sync (`app/sync/service.py`) imports wellness once during the initial sync and the history backfill. After that, `poll()` re-reads only `POLL_WELLNESS_DAYS = 7`. Wellness is stored with its raw payload in `wellness_daily`, and `upsert_wellness` replaces a day as a whole.

## Goals / Non-Goals

**Goals:**
- One shared place for every chart look decision (dots, date formatting, reveal animation), so the next chart gets it for free.
- Adding a wellness measure is one entry in a list, plus its API field.
- Motion is short, never blocks input and is fully off under `prefers-reduced-motion`.

**Non-Goals:**
- New wellness metrics (sleep score, stress, body battery). The data stays in `raw_json` for a later change.
- Interpolating chart lines between ranges (option B or C in explore). A crossfade is enough.
- Charts redrawing on window resize beyond what they do today.
- An animation library. Plain CSS transitions and the Web Animations API cover everything.

## Decisions

### D1. Change colors in `form.ts`
A new `changeTone(key, change, tsbToday, tsbWeekAgo)` returns a token name (`--success`, `--danger`, `--warning` or `--muted`), following the rules in the spec (dashboard / Colored form changes):
- `ctl`: sign of the change.
- `atl`: `>= +10` gives warning, `< 0` gives success, anything else is muted. `FATIGUE_RAMP = 10` is a named constant.
- `tsb`: `dist(t)` is how far TSB lies outside `[-30, 20]` (0 inside). A smaller distance than a week ago gives success. A larger one gives danger when today is below -30 and warning when today is above 20. Equal distance (both inside the band) is muted.

`weekChange` already finds the week-ago entry by date. A small sibling `weekAgo(days)` returns that entry, so the tile can pass both TSB values. This reverses dashboard-tiles D1 ("all changes muted"). The rule is now per metric, which avoids the "up is green" trap that D1 warned about.
*Alternatives:* coloring Form by today's zone color (it duplicates the zone label below it); one threshold table for all metrics (fatigue and form do not fit a sign rule).

### D2. Layout
```
header:  h1 Dashboard ........................ [6 weeks|3 months|1 year]
>=768:   [tiles column ~9rem] [fitness chart card, flex 1]
<768:    [tile][tile][tile]
         [fitness chart card]
then:    wellness cards (3 across from 768 px)
then:    week card
```
- The header is a flex row with `justify-content: space-between` and `flex-wrap: wrap`. On narrow screens the toggle wraps under the title with `--space-2` gap. `h1` keeps its margin, so the toggle never touches a card.
- `.overview` is a grid. `grid-template-columns: 9rem 1fr` from 768 px, with the tiles as a `<dl>` holding three rows that stretch to the chart height. Below 768 px the `<dl>` is a 3-column row above the chart. The tiles get smaller: value at `--text-lg`, label and change at `--text-sm`, padding `--space-2`.
- The chart card is created inside the grid cell, so it reads the narrower width at creation time.

### D3. Shared chart helpers in `chart-style.ts`
- `cursor()`: `points.size: 10`, `points.width: 0`, and `fill` and `stroke` resolve the series color with `typeof s === 'function' ? s(u, i) : s`. This fixes the dark dots for every chart, including `StreamCharts`. `points.show` stays off for bar series, so the Load bars in the fitness chart get no dot.
- `dateAxis()`: an x axis with day-or-longer increments only (1 day, 2, 7 and 14 days, 1, 3 and 6 months, 1 year), so uPlot never picks an hour tick. Labels are formatted by `Intl.DateTimeFormat('en-GB')`: `14 Dec` for day ticks, `Dec` for month ticks, with the year added on January ticks and on year ticks. `dateSeries()`: series 0 with `value` formatting the hovered day as `Mon 14 Dec 2026`. The fitness and wellness charts use both. `StreamCharts` keeps its elapsed-time axis.
- `reveal(el)`: runs `el.animate([{opacity: 0, transform: 'translateY(4px)'}, {opacity: 1, transform: 'none'}], {duration: 180, easing: 'ease-out'})` unless `matchMedia('(prefers-reduced-motion: reduce)')` matches. Each chart's `$effect` calls it after it builds the new plot. The old data stays on screen until the response arrives (the page keeps `days` until then), so the user sees the old chart, then the new chart fading in, with no blank frame and no layout jump. The first render animates too, which is fine.
*Alternatives:* a Svelte `{#key}` with `fade` (it overlaps the old and new node and shifts the layout); `setData` with tweened values (B, more code than the gain).

### D4. Sliding marker in `Segmented.svelte`
- The selected background moves from `button.on` to one absolutely positioned `.thumb` span inside `.track`. An effect on `value` (and a `ResizeObserver` on the track) measures the selected button's `offsetLeft` and `offsetWidth` and sets `--l` and `--r` (left and right insets) on the thumb.
- Stretch: the thumb uses `left: var(--l); right: var(--r)` with `transition: left 160ms, right 160ms`. The edge in the direction of travel gets no delay and the trailing edge gets an 80 ms delay. The thumb first grows toward the target and then catches up, which reads as motion. Direction is the sign of the index change.
- With no selection (clearable cleared) the thumb has `opacity: 0`. On the first measure there is no transition (a `ready` class is added after the first frame), so it does not fly in from 0.
- The transitions apply only under `prefers-reduced-motion: no-preference`. The thumb is placed without transition when there was no previous selection.
- `aria-pressed` and markup of the buttons are unchanged. Existing toggle tests keep passing.

### D5. `MetricCard.svelte` driven by a metric list
```ts
type Metric = { label: string; unit: string; pick: (d: LoadDay) => number | null;
                format?: (v: number) => string };   // latest value text
const METRICS: Metric[] = [
  { label: 'HRV', unit: 'ms', pick: (d) => d.hrv },
  { label: 'Resting HR', unit: 'bpm', pick: (d) => d.resting_hr },
  { label: 'Sleep', unit: 'h', pick: (d) => d.sleep_s == null ? null : d.sleep_s / 3600,
    format: (h) => formatDuration(h * 3600) }
];
```
`METRICS` lives in `src/lib/metrics.ts`. `MetricCard` takes `days` and one `Metric`. It renders the card, heading, latest value (`format` or `${Math.round(v)} ${unit}`) and `WellnessChart`, or "No data". The page renders `{#each METRICS as m}<MetricCard {days} metric={m} />{/each}`. `WellnessChart` keeps its props (dates, values, label, unit), so it stays a plain chart. The latest-value logic moves from the page into the card, unchanged.
*Alternatives:* one generic chart with N series (wellness units differ, so they need separate y scales); putting the list in the backend (presentation choices belong to the UI).

### D6. Week card and `WeekPicker.svelte`
- The page keeps `weekStart` (ISO Monday), starting at the current week's Monday minus 7 days. It loads `getLoadWeeks(sundayOf(weekStart), 1)` and drops stale responses with the same counter pattern as `loadDaily`. On failure it shows `Message kind="error"` "Could not load this week" and keeps the previous card.
- The card has a header row (week name, then the picker on the right), totals (time and load), the family bar, then the sport rows. The legend and the column header row are removed.
- `WeekPicker` (`src/lib/ui/`) has props `value` (bindable ISO Monday) and `current` (this week's Monday). It contains:
  - `<` and `>` icon buttons (`Button`/`Icon`). `>` is disabled when `value === current`. `<` has no lower bound, and the API answers zero totals for empty weeks.
  - A trigger button showing the label (`weekLabel(monday, current)`, giving "This week", "Last week" or `formatWeekRange`). It has `aria-haspopup="listbox"` and `aria-expanded`.
  - A popover `ul role="listbox"` with the 12 most recent weeks and `aria-selected` on the current value. Arrow Up and Down move focus, Enter and Space pick, Escape closes and refocuses the trigger, and a click outside (a `pointerdown` listener on `document` while open) closes it. It is positioned under the trigger with `position: absolute`. Styling uses `--surface-2`, `--border`, `--radius` and `--space-*` only.
- `weekLabel` and the Monday arithmetic go into `locale.ts` next to `formatWeekRange` and reuse its UTC calendar helpers.
*Alternatives:* native `<input type="week">` (the user ruled it out, and Safari support is poor); a month calendar grid (heavier, and weeks are the unit here).

### D7. Daily wellness refresh in sync
- `SyncState` gets `wellness_refreshed_at: datetime | None` through an Alembic migration (nullable, no backfill). The first run after deploy therefore refreshes right away, which is the one-time "pull the missing history" the user wants.
- `SyncService.refresh_wellness()` runs in `run()` after `fetch_pending`, only when `history_complete` is true and `wellness_refreshed_at` is null or more than 24 hours before `clock()`. It walks 365-day windows from today back to `min(oldest activity date, oldest wellness date)` and calls only `client.wellness(oldest, newest)`, upserting each day. `wellness_refreshed_at = clock()` is written once, after the last window. An exception propagates to `run()`'s existing error handling, so the timestamp is not written and the next sync retries from the start.
- Polling stays as it is (`POLL_WELLNESS_DAYS = 7`). The daily refresh covers late uploads of any age.
*Alternatives:* widening the poll window to 30 days (it misses older bulk uploads); a "Re-import wellness" button (the spec allows a single "Sync now" action, and it needs a manual step); a resumable cursor like the backfill (needless for about 5 cheap requests).

### D8. Tests
- `form.test.ts`: `changeTone` for every scenario in dashboard / Colored form changes.
- `chart-style.test.ts`: the dot color resolves a function stroke to its color (the regression), the date formatter has no time at day, month and year scale, and `reveal` does nothing under reduced motion (stub `matchMedia` and `Element.animate`).
- `ui.test.ts`: the Segmented thumb is hidden when cleared, and `aria-pressed` follows the selection. Sliding itself is `manual`.
- `WeekPicker` tests: previous arrow, next disabled on current, pick the fourth entry, Escape closes and refocuses.
- `page.test.ts`: last week by default (fake the clock), week without training, segments by family on the single week, family marker on a sport row, change colors on the tiles, the toggle in the header, and the wellness cards rendered from `METRICS`. Remove the 8-week and legend tests that the spec drops.
- Backend `tests/unit/test_sync_service.py` with the recorded wellness fixture and an injected clock: late upload is picked up, at most once a day, not before backfill, failed refresh is retried. Add a migration test if the existing migration tests cover new columns.
- `manual` checks: Phone viewport, Desktop tile column, Desktop wellness row, the marker slide, the range animation feel.

## Risks / Trade-offs

- [The chart is rebuilt on every range change, so a 1-year rebuild plus the fade may stutter on a slow phone] → 365 points is small for uPlot. If it stutters, reuse the instance with `setData` behind the same `reveal`.
- [The stretch effect looks odd on very different button widths] → The delays are tuned by eye in the manual check, and both values are constants in the component.
- [Full wellness refresh costs about 1 request per imported year a day] → It goes through the existing rate limiter and back-off, so it is negligible for one athlete.
- [The tile column is narrow on 768 to 900 px] → The values are 3 to 4 characters wide. `9rem` fits "Grey zone" at `--text-sm`, checked in the manual pass.
- [Colors carry meaning] → The signed number is always shown as text, so color is never the only cue.

## Migration Plan

Deploy as usual. The Alembic migration adds one nullable column and runs on start-up. The first sync after deploy refreshes all wellness. Rollback: revert the release. The column can stay, because older code ignores it.
