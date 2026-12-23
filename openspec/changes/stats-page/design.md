# Design

## Context

Everything Stats needs is stored already:
- `api/load.py:activity_rows()` gives every visible activity with local day, effective sport, moving time, load, distance, RPE and feel.
- `zones_from_payload(raw)` reads `icu_hr_zone_times` and the zone bounds.
- Each activity's `raw_json` holds `icu_ftp`, `lthr` and `threshold_pace` as they were on that day.
- `WellnessDay.raw_json` holds `sportInfo: [{type: "Ride", eftp, ...}]`, confirmed in the user's data and the fixtures.
- `api/plan.py:weeks(session, first, count, today)` builds planner weeks with workout statuses and planned/done totals.

The week groups (all_run, all_ride, orienteering, padel, disc_golf, other) are defined in `lib/form.ts:weekGroup` for the Dashboard week card.

## Goals / Non-Goals

**Goals:**
- Two read-only endpoints and one screen built from the existing components and tokens.
- The same sport groups as the Dashboard, so numbers agree across screens.

**Non-Goals:**
- No new sport groups (Swim stays in Other, as on the week card) and no group editing.
- No power or pace zone tables, and no per-activity drill-down. A row opens the Planner week, which already lists the activities.
- No derived tables or caching: the aggregation runs per request over at most 104 weeks of a single athlete.

## Decisions

### D1. Groups computed in the backend
`domain/stats.py:group_of(sport_key, family)` mirrors `weekGroup` (run and trail_run → all_run, a ride family → all_ride, orienteering, padel, disc_golf, else other). It carries a comment pointing at `lib/form.ts` and a parametrized unit test with the same cases as the frontend. The frontend keeps `GROUPS` for labels and colors.
*Alternative:* return sports and group in the client. Rejected: the zone sums would then need per-activity zone lists sent to the client.

### D2. `GET /stats/weeks?from&to&today`
A pure `weekly_stats(rows, zones_by_id, from, to)` returns `[{week_start, moving_time_s, sessions, distance_m, ascent_m, load, feel, rpe, groups: [{group, moving_time_s, sessions, distance_m, ascent_m, load, hr_zones_s: [int]}], plan}]`, newest first. Ascent is not in `activity_rows`, so the route reads `elevation_gain_m` and the zone times for the activity ids in range in one extra query. `feel` and `rpe` are means of the activities that have them. `plan` comes from `weeks(session, monday, n, today)`: workouts dated up to today, done = status `done` or `modified`, and planned/done time from those workouts' estimate and matched moving time. It is `null` when the week has no such workouts. 422 when `to < from` or the span exceeds 104 weeks.

### D3. `GET /stats/thresholds?from&to`
A pure `threshold_series(activity_rows_with_raw, wellness_rows)` returns `{ftp, eftp, lthr, threshold_pace}`, each a list of `{date, value}`. `ftp` is from ride-family activities, `lthr` and `threshold_pace` from run-family ones, using the last activity of the day. `eftp` is the `Ride` entry of `sportInfo`. Threshold pace stays in m/s (SI), and the UI formats it.

### D4. Screen layout
```
Stats                                    [12w | 6m | 1y] [range picker]
[ FTP ] [ eFTP ] [ LTHR ] [ Pace ]          threshold cards (MetricCard-like)
[ Sport split          ] [ Weekly volume (Time|Distance|Load) ]
[ Weekly table          (All | All run | All ride | ...)      ]
```
- Header: the same pattern as the Dashboard's range `Segmented`, plus the existing `DateRangePicker` for custom ranges. The custom choice deselects the presets.
- Threshold cards: `Card compact` with label, `Num` latest value, the change (green when better: higher W, lower bpm is neutral, faster pace), and a `WellnessChart` over the range (it already takes dates with nulls).
- Sport split: rows like the week card's sport rows, and the same stacked share bar (reusing the week card's bar markup or `SummaryBar` if it fits without changes).
- Weekly volume: stacked bars in plain CSS/SVG flex columns, one per week, with the height as a share of the max week. No new chart library and no uPlot bar plugin. A tooltip on hover or tap uses the chart tooltip style from `chart-style`. Toggle via `Segmented`.
- Desktop grid: two columns for split and volume, full width for the table. Phone: one column.

### D5. Weekly table
- Columns: week (`W51` and `14 Dec`), time, sessions, feel (`FeelFace` + number), plan (`5/6 · 92%`, colored), then the group columns: time, share, km, ascent, Z1..Zn. Zn is the max zone count in the range.
- The group toggle uses `Segmented` with All plus the groups present.
- Rows are links (`<a href="/planner?week=…">`) with the shared row hover.
- Heat cell: `background: color-mix(in srgb, var(--zone-i) <p>%, transparent)` with p = 10 + 50 x value/columnMax. This stays within the token-only rule.
- Below 768 px only week, time and a stacked zone bar (`--zone-i` segments by share) are shown. Plan and feel move under the week label as muted text.

### D6. Loading
Each section renders its `Card` frame at once with `Skeleton` contents (`loading-skeletons` D3). The thresholds and weeks requests run in parallel, so each section resolves on its own.

## Risks / Trade-offs

- [Zone definitions change over time (different bounds per activity)] → zone times are summed by zone number as the source reports them; the table heading shows only "Z1..Zn", no bounds.
- [`weeks()` does more than compliance needs (days, tiles)] → acceptable for at most 104 weeks on a single-user server. If it is slow, extract its matching step, but not before measuring.
- [The group rule is duplicated in Python and TypeScript] → the shared test table keeps them in step.
