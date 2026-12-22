# Design

## Context

See proposal.md (Why). Current state that shapes the approach:
- `Activity` keeps the verbatim intervals.icu payload in `raw_json` (about 186 keys: `device_name`, `source`, `icu_hr_zones`, `icu_hr_zone_times`, `icu_power_zones`, `icu_ftp`, `icu_zone_times`, `pace_zones`, `threshold_pace`, `pace_zone_times`, `gap`, `stream_types`, ...). The original file is stored under `raw/fit/` (`_original_ext` tells FIT, GPX and TCX apart). Streams are stored under `raw/streams/` and as one `ActivityStream` row with one zlib-compressed blob column per channel.
- `ActivityAnnotation` holds user data (feedback, sport override). Import, poll and rebuild never write it.
- `activity_rows` in `app/api/load.py` feeds daily load, weekly totals and the plan week endpoint (Dashboard calendar, planner matching).
- `SyncService.fetch_pending` downloads details for `detail_status == "pending"`, newest first, at 1 request/s.
- The Dashboard's Last activity card downloads the full streams of one activity and computes its SVG in the browser with `trackPath` in `streams.ts`.
- `stream_types` in the fixture shows that Garmin runs carry `stance_time`, `stance_time_balance`, `vertical_oscillation`, `vertical_ratio`, `step_length`, `respiration` and `temp`. Run `average_cadence` is about 78, so intervals.icu reports run cadence per leg.
- UI building blocks: `Segmented` (sliding thumb), `WeekPicker` (popover listbox with keyboard handling and above/below placement), `SportIcon`, `Num`, `Button`, `Message`, `calendar.ts` (`monthMondays`, month grid), `chart-style.ts` (`axis`, `cursor`, `line`), tokens in `tokens.css` (`--sport-<family>`, `--success`, `--warning`, `--danger`).

## Goals / Non-Goals

**Goals:**
- One migration for the first round (0011) and one for round 2 (0012, D16), because 0011 is already committed. Every new normalized value can be rebuilt from raw, and every derived value can be deleted and recomputed.
- The list makes no per-item extra requests: thumbnails come with the page.
- Shared pickers and tiles live in `lib/ui/` and are used by both screens (and the Dashboard where it fits).

**Non-Goals:**
- A UI to see or restore hidden activities. The API supports unhiding; a screen for it can come later.
- Writing anything back to intervals.icu.
- Per-lap charts, splits other than device laps, multisport FIT handling (all lap messages of the file are listed).
- Respiration, temperature, the payload's summary stats beyond what the specs name (TRIMP, decoupling, ...): later change.

## Decisions

### D1. Schema (one Alembic migration, `0011_activities_rework`)
```
activity_annotation  + hidden BOOLEAN NOT NULL DEFAULT 0          (user data)
activity             + device_name TEXT NULL, device_kind TEXT NOT NULL DEFAULT 'other'
                     + streams_version INT NOT NULL DEFAULT 0
                     + laps_status TEXT NULL     -- NULL = not parsed yet, 'done', 'none'
activity_stream      + grade, stance_time, stance_balance, vertical_oscillation,
                       vertical_ratio, step_length  (blob, NULL)   [+ gap, see D4]
activity_lap         (activity_id FK CASCADE, idx, start_offset_s, elapsed_s, moving_s,
                      distance_m, avg_speed, avg_hr, max_hr, avg_power, avg_cadence,
                      ascent_m)  PK(activity_id, idx)              (normalized)
activity_track_thumb (activity_id PK FK CASCADE, points TEXT JSON) (derived)
```
The migration fills `device_name`/`device_kind` from `raw_json` with the same normalizer, as 0007 did for source load. Laps and thumbnails need files and streams, so they are filled at startup (D6), not in the migration.

### D2. Hidden activities
`ActivityAnnotation.hidden`, set by `PUT /api/activities/{id}/hidden` with body `{"hidden": bool}`. That one endpoint works on hidden activities, so unhiding is possible. Leaving hidden activities out happens in two places only:
- the activities query helper used by list and detail (detail answers 404),
- `activity_rows` in `load.py`, which covers daily load, fitness/fatigue/form, weekly totals and the plan week endpoint. A hidden activity therefore also stops fulfilling a planned workout.

A hidden activity that is deleted at the source is removed with its annotation, as today.
*Alternative:* a tombstone table plus a hard delete. Rejected: not reversible, and it needs sync to consult a second table.

### D3. Device
`device_from_payload(payload) -> (name, kind)` in `domain/training.py`, called from `activity_from_payload`: kind `zwift` if `source == "ZWIFT"` or the name contains "zwift"; else `bike_computer` if the name contains "edge"; else `watch` if `source == "GARMIN_CONNECT"` or the name contains "garmin"; else `other`. All checks ignore case. The UI shows the name without a leading "Garmin ", after the date with a dot separator (D12). The UI shows the name only, no icon (round 4); the kind stays stored.

### D4. Stream channels and GAP (spike first)
Task 1.1 records one real streams response of a Garmin run, requesting the current types plus `grade_smooth`, `gap`, `stance_time`, `stance_time_balance`, `vertical_oscillation`, `vertical_ratio`, `step_length`. The response is anonymized as fixture `streams_run_dynamics.json`. The result decides:
- **GAP stream returned:** add `gap` to `STREAM_TYPES` and to `activity_stream`.
- **Not returned:** store `grade` and compute GAP in the browser from `velocity` and `grade` with the Minetti energy-cost model (`streams.ts`, pure, unit tested). The activity's payload `gap` average is shown as the chart's headline, so it matches intervals.icu.

**Outcome (2026-12-21):** intervals.icu rejects `gap` (422 "Invalid stream type [gap]"), so there is no GAP stream: the "Not returned" branch applies. We store `grade_smooth` as `grade` and compute GAP in the browser. Confirmed units in `streams_run_dynamics.json`: stance_time 244-765 ms, stance_time_balance 41-50 % left, vertical_oscillation 25-126 mm, vertical_ratio 3.2-31.5 %, step_length 390-1623 mm. The activity also lists `stance_time_percent`, `respiration`, `torque`, `fixed_altitude`; they are not planned and not requested. The detail API exposes the payload average as `avg_gap_speed` (m/s) for the GAP headline.

The spike also confirms units: expected stance time in ms, vertical oscillation and step length in mm, vertical ratio and stance balance in %. Display: ms, cm, %, m, "% L". Run cadence is shown as `x2` spm. Other sports keep rpm.

### D5. Streams refresh
`STREAM_CHANNELS_VERSION = 1` in `sync/store.py` (imported by `sync/service.py`), stored per activity in `streams_version` when streams are saved. A new `refresh_streams(should_stop)` step runs after `fetch_pending` in the worker loop. It picks the newest activity with `detail_status == "done"` and `streams_version < VERSION`, downloads only its streams (not the original file), stores raw and normalized as `store_details` does, and sets the version. A source without streams for it still bumps the version. Restarts resume naturally because the selection is by column. User data is untouched because only `ActivityStream` and raw streams are rewritten. Raising the constant later reuses the same mechanism.

### D6. Laps
`fitdecode` (pure Python, small) reads `lap` messages: `start_time`, `total_elapsed_time`, `total_timer_time`, `total_distance`, `enhanced_avg_speed`/`avg_speed`, `avg_heart_rate`, `max_heart_rate`, `avg_power`, `avg_cadence`, `total_ascent`. `laps_from_fit(bytes, start) -> list[dict]` lives in `domain/training.py` (no I/O). It is called:
- in `store_details` when the original is FIT (`laps_status = 'done'`, or `'none'` for GPX/TCX/missing/undecodable, logged),
- in `rebuild_normalized` from `raw/fit/`,
- at startup by `fill_missing(session, data_dir)` (called from `lifespan` after migrations) for `laps_status IS NULL`. The same function computes missing thumbnails (D7). It runs once and is cheap on later starts.

Test fixtures: a small FIT file with three laps, generated by a test helper using `fit-tool` (dev dependency only). The FIT format is binary, so recording a real file would leak personal data.

### D7. Track thumbnail
`track_thumb(lat, lng) -> list[[x, y]] | None` in `domain/training.py` ports `trackPath`: at most 64 points (even stride plus the last point), longitude scaled by cos(mean latitude), fitted into a 96 x 64 box with the aspect ratio kept, rounded to 0.1. It is written to `activity_track_thumb` whenever streams are saved (import, refresh, rebuild) and by `fill_missing`. `ActivitySummary.track: list[tuple[float, float]] | None` comes from an outer join. The frontend draws `<polyline>` in `viewBox="0 0 96 64"`. `trackPath` and the Dashboard's streams request are removed; `LastActivity` uses `activity.track`.

### D8. List API filters
`GET /api/activities?q=&from=&to=&sport=|family=&offset=&limit=`. `from` uses `Query(alias="from")`.
- Local date: `date(datetime(start_time, printf('%+d seconds', utc_offset_s)))` between `from` and `to`. `from > to` gives 422.
- Name: SQLite `LIKE`/`lower` only fold ASCII, and names contain Polish letters. The engine's `connect` hook registers a deterministic `casefold(text)` function. The filter is `casefold(name) LIKE '%' || :q || '%' ESCAPE '\'`, with `q` casefolded and `%`/`_` escaped.
- Family: join `Sport` on the effective sport key and filter `Sport.family`. An unknown family (no catalog sport has it) and sport plus family together give 422.
- `has_feedback` is removed from `ActivitySummary`, `ActivityDetail` and `feedback.py`.

### D9. Detail API additions
`ActivityDetail` gains `device: {name, kind}`, `zones` and `laps`:
- `zones` is computed at read time from `raw_json` by `zones_from_payload` (pure). It returns `{hr?, power?, pace?}`, each a list of `{zone, low, high, secs}`.
  - HR: upper bounds from `icu_hr_zones`, seconds from `icu_hr_zone_times`.
  - Power: `icu_power_zones` (% of FTP) times `icu_ftp`, seconds from `icu_zone_times` Z1-Z7 (Sweet Spot excluded, it overlaps).
  - Pace: `pace_zones` (% of threshold) with `threshold_pace` and `pace_zone_times`.
  - The last zone has `high = null`. A kind is absent when its inputs are missing or all its seconds are 0.
- `laps` come from `activity_lap`.

Zones stay in the payload because they are only needed on the detail screen. Normalizing them would add a table without a reader that needs SQL.

### D10. Frontend: shared components (`lib/ui/`)
- **`SportPicker`**: trigger button showing the dot, icon and name of the choice, plus a popover listbox built like `WeekPicker` (focus, arrows, Escape, above/below). Props: `sports`, `value: {kind: 'sport' | 'family', key} | null`, `families = false` (family headers selectable), `all = false` ("All sports" row). The filter uses `families` and `all`; edit mode uses neither. Families are ordered by `FAMILIES` in `form.ts`.
- **`DateRangePicker`**: trigger shows "1 Dec - 7 Dec 2026" or "Any date". Popover with one month grid from `calendar.ts`, month arrows, and Clear. The first click sets the start; the second sets the end, swapped when earlier. Days in between are tinted.
- **`ActivityTile`**: the Last activity markup moved here (dot, icon, name, date, distance, time, load, polyline), with an optional `label` prop. `LastActivity` becomes `ActivityTile label="Last activity"`.
- **`FeelFace`**: 24 x 24 face whose mouth curve goes from sad (1) to happy (5). Colors: 1 `--danger`, 2 `--warning`, 3 `--muted`, 4 `color-mix(--success 60%, --muted)`, 5 `--success`. Used for display and, as 5 toggle buttons, as the feel input in edit mode.
- **Tokens:** `--metric-hr: #ff6b6b`, `--metric-speed: var(--accent)`, `--metric-power: #c9a0f0`, `--metric-elevation: #7fcf9c`, plus an alpha variant of elevation for the area fill. `tokens.test.ts` gets the contrast checks it does for other chart tokens.
- **Round-2 tokens:** `--metric-cadence: #f2994a` (orange), `--metric-stride: #68c4c4` (teal), and running-dynamics bands `--band-excellent: #c9a0f0` (purple), `--band-good: #7fa8e0` (blue), `--band-average: #7fcf9c` (green), `--band-fair: #f2994a` (orange), `--band-poor: #ff6b81` (red). `tokens.test.ts` checks them at 3:1 like the other chart tokens. GAP uses `--metric-speed`.
- **Picker triggers:** `SportPicker` and `DateRangePicker` triggers share one style: content left-aligned (`justify-content: flex-start`), the chevron pushed right with `margin-left: auto`.
- **Round-3 popups:** from 640 px the popup is as wide as its trigger (`width: 100%`); triggers are at least 12rem (14rem in the Activities filter bar, where the search field is capped at 20rem). On open, `show()` measures the popup: it opens above when below is too short and above has more room, gets `max-height` equal to the free space (scrolls), and is right-aligned (`.end`) when it would pass the right edge.
- **Round-4 popups:** the popup is `width: 100%` of its trigger at every viewport width (the 640 px media queries are gone).
- **Feel input:** `Segmented` takes an optional `content` snippet, used to render `FeelFace` steps (button `aria-label` is the feel label). The old round face buttons are removed.

### D11. Activities screen
```
h1 Activities
>= 40rem container: [ search............ ] [ Any date      v ] [ All sports    v ]
<  40rem container: [ search.......................................... ]
           [ Any date            v ] [ All sports           v ]
+-----------------------------------------------------------+
| (o)[icon] Morning Run                          /\_/\      |
|           20 Dec 2026  10.2 km  52:10  64 HR   track     |
+-----------------------------------------------------------+
```
Filter state is one object parsed from and written to the URL (`q`, `from`, `to`, `sport` | `family`) with `goto(..., {replaceState, keepFocus, noScroll})`. A change resets pagination, guarded by a filter key the way `forSport` works today. Search is debounced by 250 ms. The infinite scroll sentinel is kept.

The two pickers sit in one wrapper (`.pickers`, flex row), so they never separate. Below 640 px the wrapper takes `flex-basis: 100%` and each picker `flex: 1`, which puts the search alone on the first row.

### D12. Detail screen layout and edit mode
```
>= 768 px: header (full width)
           [ left: stats grid (incl. Load), RPE + face, comment ] [ right: map, sticky ]
<  768 px: header, map, stats, feedback   (map hidden when no GPS: left spans both)
below:     <hr>, combined chart, zones | laps (two columns >= 768), per-metric grid

header:    (o)[icon]  20 Dec 2026, 07:12 · [watch] Forerunner 965        [pencil Edit]
                      Morning Run
```
- `editing` and a `draft` (name, sport override, rpe, feel, comment) live in the page. The name field sits above the sport picker, prefilled with the current name.
- Save calls `setName` only if the name changed, then `setSport` only if the override changed, then `saveFeedback` only if feedback changed, then leaves edit mode. Cancel discards the draft.
- Delete is a two-step inline confirm (the button turns into "Delete activity?" with Confirm/Cancel) instead of `window.confirm`, so it is testable and styled. Confirm calls the hide endpoint and does `goto('/activities')`.
- The edit button is a ghost `Button` with a pencil `Icon` and "Edit", vertically centered (UI conventions below), at the header's right.
- Date and device line: a `flex-wrap` row of two items. The dot is the device item's `::before`, placed in its left margin; the row has a matching negative left margin and `overflow: hidden`. When the device wraps below the date, its dot falls into the clipped margin, so two lines show no dot. No JS measuring.
- Summary values: `<dl>` of `<div><dt/><dd/></div>` cells in `repeat(auto-fill, minmax(7rem, 1fr))`. `dt` is muted and small above `dd`. Load is the last cell ("Load", value `64 HR` via `loadText`); nothing under the title.
- The "Saved" banner is a fit-content pill with `--space-3` above it.
- Feedback block (read-only): no "Feedback" heading and no source marking (also not in edit mode). One row: `RPE` label, `n/10` where `n` has `color: color-mix(in oklab, var(--danger) p%, var(--success))` with `p = (n - 1) / 9 * 100`, then `FeelFace` and the feel label. Below, when a comment exists, a small muted "Comment" label above the text.

### D13. Map
`smoothTrack(coords, 5)` in `streams.ts`: centered moving average over 5 points, ends kept. The cost is O(n) once per activity. The line uses `line-width: 4`, `line-join/cap: round`, color `--sport-<family>` passed as a prop. The cursor marker keeps the raw position for the sample.

### D14. Combined chart (`ActivityChart.svelte`, replaces `StreamCharts.svelte`)
- One uPlot with scales `hr`, `speed`, `power`, `elev`. Elevation is drawn first as a filled area. Pace uses `dir: -1` and a data-fitted range, as today.
- Toggles are custom chips (`MetricToggle`) in the metric color. The uPlot legend is hidden. Each chip shows the value under the cursor, or nothing when not hovering. This covers "values appear under the cursor" for unlabeled metrics.
- Layout: one flex row with the chips on the left and the `Segmented` Time | Distance on the right (`margin-left: auto`). The speed chip shows km/h with one decimal. A horizontal rule separates the chart section from the summary above.
- Switching the axis must not move the page. The likely cause of the jump is the plot wrapper collapsing while uPlot is destroyed and recreated; the wrapper gets a fixed height so the document keeps its length. Confirm the cause in the browser first.
- Axes: the visible metrics in fixed order hr, speed, power, elev. The first gets the left axis, the second the right axis, both with `stroke` in the metric color; the others get `show: false`.
- A toggle or x-mode change rebuilds the plot. It is cheap at about 10k points and simpler than mutating axes.
- X mode: `Segmented` Time | Distance. Time uses `movingTime`. Distance uses `distance / 1000` with the same pause handling (paused samples share a distance, so nothing to cut). Without a distance channel there is no toggle.
- Cursor sync: one `uPlot.sync('activity')` key for the combined and per-metric charts. `oncursor` drives the map marker as today.

### D15. Zones, laps, per-metric charts
- `ZoneBars.svelte`: rows "Z2 135-150 bpm ===== 40 % 20:00" (percentage right after the bar). Bar color is a lightness ramp of the metric color (HR red, power purple, pace blue). One bar per zone the payload has: the count comes from the athlete's intervals.icu zone settings (7 HR zones there give 7 bars, which is intended). Each kind has an `h3` heading ("Heart rate zones", "Power zones", "Pace zones").
- Zones and laps are two separate blocks with their own `h3` ("Laps") and `--space-5` between them (also when stacked below 768 px), so they do not read as one table.
- Round 4: every widget (zone block, laps, per-metric chart) is the same card (`--surface`, border, `--radius`, `--space-3` padding) with the same title style (`--text-sm`, normal weight, `--text` color), and all sit `--space-4` apart. The combined chart is closed by a horizontal rule. The metric chip with `on` always renders its value slot (`min-width: 9ch`, tabular numbers).
- `LapsTable.svelte`: a bordered card; the hovered row is highlighted whole (`tr:hover`); right-aligned `Num` cells. The power column only when any lap has power. Pace or speed per family. Run cadence is not in the table.
- `MetricChart.svelte`: 130 px uPlot, title plus average (`Num`), or the value at the cursor while hovering. The average is the mean of non-null samples, except GAP, which uses the payload average (D4). The header is `white-space: nowrap` and the value has a fixed width in `ch`, so it never wraps.
- Each `Series` from `metricSeries` carries `color` and `draw: 'line' | 'dots'`. GAP: line, `--metric-speed`. Cadence: dots, `--metric-cadence`. Stride length: dots, `--metric-stride`. Ground contact time, balance, vertical oscillation, vertical ratio: dots colored by band.
- Dots: uPlot series with `paths: () => null` and `points: { show: true, size: 3 }`. A banded metric becomes one points-only series per band (samples outside the band are null), so uPlot draws the colors itself. The header value reads the unsplit samples.
- Bands, `band(key, value)` in `streams.ts` (pure), Garmin Connect's five running-dynamics colors: purple "excellent", blue "good", green "average", orange "fair", red "poor":

  | metric | purple | blue | green | orange | red |
  |---|---|---|---|---|---|
  | ground contact time (ms) | < 218 | 218 to < 249 | 249 to < 278 | 278 to 308 | > 308 |
  | vertical oscillation (cm) | < 6.4 | 6.4 to < 8.2 | 8.2 to < 9.8 | 9.8 to 11.5 | > 11.5 |
  | vertical ratio (%) | < 6.1 | 6.1 to < 7.5 | 7.5 to < 8.7 | 8.7 to 10.1 | > 10.1 |
  | contact balance (% left) | none | none | 49.3 to 50.7 | 47.9 to < 49.3 or > 50.7 to 52.2 | outside 47.9 to 52.2 |

  Half-open bounds leave no gaps between Garmin's integer or one-decimal limits.
- Running dynamics (stance time, balance, vertical oscillation, vertical ratio, step length) are returned by `metricSeries` for the run family only. A ride never shows them, even when a channel has data. The UI label of `step_length` is "Stride length" (Garmin's name for the same per-step distance); the channel key stays `step_length`.
- Grid: `repeat(auto-fill, minmax(min(100%, max(26rem, (100% - 2 * var(--space-4)) / 3)), 1fr))` with `gap: var(--space-4)` (was `--space-3`). Each chart is at least 26rem wide (or the full width when the screen is narrower), so narrow screens get one column, and at most 3 columns. Each chart is a card (`--surface`, border, padding) so neighbors are clearly apart.
- `chartSeries` in `streams.ts` splits into `mainSeries(streams, family)` and `metricSeries(streams, family)` returning only channels with data.

### D16. Name override (round 2)
Migration `0012_activity_name` adds `activity_annotation.name TEXT NULL` (user data, like `sport_key`). 0011 is committed and stays unchanged. `PUT /api/activities/{id}/name` with body `{"name": str | null}` (`max_length=200`) answers `ActivityDetail`, like the sport endpoint. The name is trimmed; empty or null clears the override. The effective name is `coalesce(activity_annotation.name, activity.name)`, used by the list, the detail, the `q` filter (`casefold` on the effective name) and `activity_rows` (plan week). Import, poll and rebuild never write it.
*Alternative:* adding `name` to the feedback body. Rejected: the feedback endpoint has its own source fallback semantics, and Save already calls one endpoint per concern.

### UI conventions
- An icon next to text is always vertically centered with it (`display: inline-flex; align-items: center; gap: var(--space-1)` on the pair). This applies to the edit button, device, feel face and label, sport picker rows and any new icon+text pair.
- The fixed navigation has `z-index: 20`, above popovers (10) and positioned chart elements, so charts never draw over the bottom bar.

## Risks / Trade-offs

- [intervals.icu may not return a GAP stream, or may use different units] → Spike task 1.1 runs before any schema work; D4 has a fallback.
- [Refreshing all streams takes time and requests] → It runs after regular sync work at the existing 1 request/s. A few thousand activities take about an hour once. Sync status is unaffected.
- [`fit-tool` is not actively maintained] → Dev dependency only, used to build fixtures. If it breaks, commit the generated `.fit` fixture instead.
- [FIT files with odd laps (zero-length, multisport)] → Laps are listed as recorded. Zero-duration laps are dropped by the normalizer.
- [Custom `casefold` SQL function] → Registered on every connection in the existing `connect` hook, which tests already exercise. Without it the name filter would miss "Łódź" for "łódź".
- [Rebuilding uPlot on toggle loses the zoom state] → There is no zoom on these charts today, so nothing is lost.
- [Hidden activities stop fulfilling planned workouts] → Intended: hidden means "as if it did not happen".

## Migration Plan

1. Deploy runs migration 0011 (columns default to visible, `streams_version = 0`, device filled from raw).
2. On startup `fill_missing` parses laps from stored FIT files and computes thumbnails.
3. The worker refreshes streams newest first in the background. Running dynamics and GAP appear for older runs as they are refreshed.
4. Round 2 deploy runs migration 0012 (`activity_annotation.name`, null for every activity, so all names stay the source names).

Rollback: the previous build ignores the new columns and tables. Restoring the pre-deploy backup is not needed.
