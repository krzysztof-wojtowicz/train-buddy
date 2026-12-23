# Design

## Context

`WellnessDay` has columns for `hrv`, `resting_hr`, `sleep_s` and `sleep_score`, and keeps the whole payload in `raw_json`. The user's data also reports `sleepQuality`, `steps` and `floorsClimbed`, and not body battery, VO2max, SpO2 or stress (checked against their database during exploration). `GET /wellness/recovery?today` already returns the 7-day and 60-day HRV and resting-HR statistics and last night's sleep that the Dashboard card uses. The Recovery color rules (HRV status, sleep score bands, resting-HR change) are implemented for that card. `WellnessChart.svelte` draws one dated series in uPlot with gaps for nulls. `lib/metrics.ts` holds a small `Metric` list (label, unit, pick, format).

## Goals / Non-Goals

**Goals:**
- One series endpoint and one screen, and the existing recovery summary for the tiles.
- Adding a metric later is one entry in the metric list (plus one field in the series), not a new component.

**Non-Goals:**
- No metrics the account does not deliver, and no Garmin integration.
- No correlation views (e.g. HRV against load) in this change.
- No new normalized wellness columns.

## Decisions

### D1. Raw fields read at request time
`GET /wellness/series?from&to` selects the `WellnessDay` rows in range and returns the columns plus `sleep_quality`, `steps` and `floors` from `json.loads(raw_json)` (`sleepQuality`, `steps`, `floorsClimbed`). This follows the existing `avg_gap_speed` precedent in the activity detail. At most 366 rows per request.
*Alternative:* new columns with a migration and a rebuild. Rejected for now: the raw read is cheap, and the columns can be added when a query needs to filter on them.

### D2. Tiles from the recovery summary and the series
The HRV and Resting HR tiles and last night's sleep come from `/wellness/recovery` (the same numbers as the Dashboard). Steps and floors take the latest day with a value from the series, and their 7-day average over the last 7 days of it. The sleep quality label is the one of the day last night's sleep belongs to. The color helpers used by the Recovery card are moved, if needed, to a shared module (`lib/recovery.ts`) so both screens use them.

### D3. Metric list drives tiles and chart
`lib/metrics.ts` becomes the Health metric list: `{key, label, unit, pick(day), format, band?}` for hrv, resting_hr, sleep (hours), steps and floors. Each tile and the chart read from it. The tile row is a `role="radiogroup"` of buttons styled as `Card` with the shared hover. The selected tile has the active-nav look (surface-2 and a primary marker). Arrow keys move the choice.

### D4. `WellnessChart` extended, not replaced
Optional props: `height` (default 120, 240 on Health), `average` (a second series drawn muted) and `band` (`{low, high}` drawn as a filled band in `--surface-2`). The 7-day average is a trailing mean over the days with values in `lib/metrics.ts` (`rolling7`). The hover shows the date and the value with the existing cursor style. Dashboard callers are unaffected (defaults).

### D5. Navigation with five destinations
The bottom bar gets five equal items. Labels stay at `--text-sm`, and on a 360 px viewport each item is 72 px wide, which fits "Activities". A `health` icon (heart) and a `stats` icon (from `stats-page`) come from the same icon set.

### D6. Recovery card as a link
The Dashboard Recovery card becomes a clickable `Card` (an `<a href="/health">`), like Last activity.

## Risks / Trade-offs

- [Steps of today are partial until the watch syncs] → the tile shows the latest day as-is, and the 7-day average smooths it.
- [The sleep quality scale may differ from 1 Great … 4 Poor] → pinned by a test on the intervals.icu values. If the user's data shows otherwise, fix the label map. The spec scenario names the mapping.
