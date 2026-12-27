# Design

## Context

See proposal.md for motivation. Facts that shape the approach:

- `WellnessDay.raw_json` keeps the whole intervals.icu wellness payload, which has a `vo2max` field (often empty).
- Garmin's Personal API publishes its OpenAPI document inside its docs page. It has VO2 max and HRV with Garmin's baseline. It has **no** training readiness and **no** race prediction. The answer of the token endpoint is not in that document.
- `MonthCalendar` always shows 6 weeks, but a month change clears `weeks`, and a cell is 38 px high with a loading dot and 36 px without dots. A "+n" label is taller still.
- On the activity page only the map gates the reveal. Sports, streams and the two chart modules arrive on their own, so the page changes several times.
- `.analysis` is a grid without `minmax(0, 1fr)`, so the plan table widens the page on a phone.
- The app has no login; access is limited by the tailnet. `/mcp` accepts local requests only.

## Goals / Non-Goals

**Goals:** every group leaves the app working with green gates; readiness is explainable from its parts; a failure of Garmin or the weather never affects anything else.

**Non-Goals:** no new runtime dependency, no chart library change, no push notifications, no generic settings store.

## Decisions

### D1. Design rules (`docs/design.md`)
Written in group 1, read by every frontend group:

1. One main figure per card, at least twice the size of its label. Labels are muted and in sentence case, never uppercase.
2. No bordered box inside a card. Separate rows with space or one hairline; a pressable row uses the `--surface-2` fill.
3. Color carries meaning (sport, zone, state). No colored text for decoration, no gradient on text, buttons or cards, no glow, no shadow.
4. Units are smaller and muted next to their number. Numbers use `Num`.
5. Density follows importance: the first card of a page is roomy, reference tables are tight. Do not give every card the same grid.
6. Copy is short and concrete. No sentence that explains what the user already sees.
7. Motion explains a change (drawing, sliding, crossfading) once, under 1.3 s, and never loops.
8. Icons only where they are faster to read than the word.

`docs/engineering.md` loses its backdrop exception.

### D2. Plain background
Tried in group 1 and removed in group 13 after daily use: a slowly moving gradient behind translucent cards. Pages have the plain `--bg` and every surface is opaque; no `--card-bg` token, no grain.

### D3. Page transitions
`onNavigate` in the layout with `document.startViewTransition`, when supported and motion is allowed. `main` gets `view-transition-name: page` and crossfades in 180 ms with a 6 px rise; the root group does not animate, so the navigation stays still. Navigation within one path (`/planner?week=`) does not transition. Without support, pages switch as today.

### D4. Dashboard grid
DOM order stays the phone order. From 1024 px named grid areas: row 1 form | calendar, row 2 rest | goals. Row 1 stretches; the chart takes the height the calendar leaves (`FitnessChart` reads its container's height in its `ResizeObserver`, 200 px minimum). The goals area is `position: relative` with the card at `inset: 0`, so the left side alone sets the height; `min-height: 18rem`. Its list scrolls with `scrollbar-width: none` and a fade mask at the cut edge, and stays keyboard-focusable. Below 1024 px there is no limit.

Calendar: keep `weeks` and `events` until the new month arrives; `calendarDays` matches by date, so old data simply shows no dots on other dates. The dot lane gets a fixed height that fits the "+n" label.

### D5. Garmin client and storage
`integrations/garmin.py`, httpx like `IntervalsClient`:

- `POST https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token` with `Authorization: ApiKey <key>` answers with an access token as plain text (not JSON), valid at most 24 h; no refresh tokens. Keep it in memory, exchange again on a 401 once, then report an authentication error.
- `GET /metrics-service/metrics/maxmet/daily/{start}/{end}` -> `[{generic, cycling: {calendarDate, vo2MaxPreciseValue, vo2MaxValue}}]`. `generic` is running.
- `GET /hrv-service/hrv/daily/{from}/{to}` -> `hrvSummaries[]` with `calendarDate`, `weeklyAvg`, `lastNightAvg`, `baseline.balancedLow/balancedUpper`, `status`; 204 without data.
- 1 s between requests, windows of 28 days, stop on 429 until the next run after the regular 3 h interval.

Table `garmin_day` (`date` PK, `vo2max_run`, `vo2max_ride`, `hrv_low`, `hrv_high`, `raw_json`, `fetched_at`). A `GarminService` runs in the existing `SyncWorker` thread after the intervals.icu pass, in its own error scope: at most every 3 h from 7 days before the last success (365 days at most and on the first run), newest window first. Its state (last success, last error, auth failed) is one row in `garmin_state`. Garmin runs only when intervals.icu is configured, because the worker does.

`scripts/record_garmin_fixtures.py` records the kind of the token answer (redacted) and both endpoints, anonymized. **The user runs it**, since agents may not read `.env`. Parsing is finished only against those fixtures.

Alternative: unofficial libraries with the account password. Rejected: unmaintained login, account lockouts.

### D6. Readiness
`domain/readiness.py`, pure. Each part is 0-100, linear between the points given:

| Part | Weight | Input | Score |
|---|---|---|---|
| hrv | 30 | 7-day average against the HRV range | inside 90; below: -45 per half-width under the low edge; above: -20 per half-width over the high edge, at least 50 |
| sleep | 30 | newest night (today or yesterday) | Garmin's sleep score, else duration / 8 h, at most 100 |
| load | 20 | form (TSB) of yesterday | +5 or more 100; -10: 70; -30: 30; -50 or less: 0 |
| rhr | 10 | 7-day average minus 60-day mean | 0 or less 100; +3: 60; +8 or more: 0 |
| check_in | 10 | mean of the given answers | best answers 100, worst 0 |

The score is the weighted mean of the parts present, rounded. Without both hrv and sleep there is no score. It is `provisional` while hrv, sleep, load or rhr is missing; a missing check-in does not count, or every morning would start provisional. Illness or injury caps it at 24. Levels: 75+ Ready, 50-74 Moderate, 25-49 Low, below Very low. Yesterday's form keeps the score steady while today's training is recorded.

HRV range: Garmin's balanced range of the newest `garmin_day` within 7 days, else 60-day mean +- one SD, else none. One helper serves readiness, Recovery and Health.

### D7. Performance
`GET /performance?today`: newest VO2 max for run and ride within 90 days, Garmin first, else the `vo2max` of the wellness payload (as run). Race estimates for 5 km, 10 km, half and marathon from the run threshold pace, taken as the pace of a 60-minute race: `T = 3600 * (D / (v * 3600)) ^ 1.06` (Riegel). Not from VO2 max: the threshold is what the app already plans with. Shown as "estimate".

### D8. Check-in and Today
Table `check_in` (`date` PK, `energy`, `soreness`, `stress`, `mood` as nullable 1-5, `unwell` bool, `note`, `updated_at`). `GET/PUT /check-in/{date}`; PUT replaces the day. For soreness and stress 1 is best; the UI names both ends.

`/today` loads readiness, plan, check-in and weather independently, one error or placeholder each. Answers save on tap, the note on blur. On `/today` the navigation marks Dashboard. The Dashboard header gets a "Today" button, with a dot while today has no check-in.

### D9. Weather
`integrations/open_meteo.py`: town search (geocoding) and today's forecast. One row `place` (name, lat, lon rounded to 2 decimals), chosen in Settings, never derived from activities. The forecast is cached in memory for 1 h per place. No place: the block offers a link to Settings.

### D10. Calendar feed
`GET /api/calendar.ics`, built by a pure function in `domain/calendar_feed.py` (escaping, 75-octet folding, CRLF). All-day events from 28 days back onward, skipped workouts left out. UID `workout-<id>@train-buddy`, `DTSTAMP` and `LAST-MODIFIED` from the workout, `REFRESH-INTERVAL` 1 h. Settings shows the address built from the page's own origin, as a `webcal://` link and a copy button.

The phone must fetch it itself over the tailnet, which only a real iPhone can prove (task 8.3, by the user). If it fails, CalDAV becomes its own change. Alternative now: CalDAV with an app password. Rejected as a start: a stored iCloud credential and two-way state for the same all-day entries.

### D11. Activity page
- **One gate**: `revealed` turns true once, when sports, detail, streams (or `has_streams` false), both chart modules and the map (ready, failed, not needed, or 5 s late) are settled. Until then one skeleton; it matches the page at every width, the map slot included. The content then fades in over 200 ms.
- **Drawing**: charts reveal with a `clip-path` animation on their plot, 900 ms, once per opened activity, not on toggles. The track draws in 1200 ms with the same start.
- **Track color**: the source gets `lineMetrics: true` and the layer uses `line-gradient` for everything: one color, a metric ramp of at most 64 stops, and the drawing (transparent past the current progress). `trackCoords` also returns sample indices so values line up. The ramp runs `--zone-3` (low) over `--zone-4` to `--zone-6` (high) between the 5th and 95th percentile, so a stop does not flatten it.
- **Picker**: `OptionPicker` in the map's top right corner, with a two-value legend beside it.
- **Credit**: MapLibre's own control is off. One tiny muted line "© OpenMapTiles © OpenStreetMap" with links (OpenFreeMap's own credit is optional). The OSMF guideline names no minimum size, only legible text, and allows collapsing after 5 s or on a map interaction when an "i" button keeps the credit reachable.
- **Layout**: from 768 px zones and laps are `minmax(16rem, 1fr) minmax(0, 2fr)`, below that one `minmax(0, 1fr)` column. The summary shows distance, time and pace or speed as main figures, the rest as a quiet second row.
- Up to 480 px the plan table puts length and target under the step chip and drops power.

### D12. Stats by day
`GET /stats/days?from&to` (at most 31 days) returns `date` and `groups`, reusing `_group`. `WeeklyVolume` takes generic bars (`start`, `label`, `groups`) and is titled "Daily volume" for ranges up to 7 days. The weekly table keeps showing the 1-2 overlapping weeks, counted within the range as the API already does.

### D13. Winter sports
Family `winter`, keys `ice_skating` ("Ice skating") and `nordic_ski` ("Nordic ski"), both outdoor with GPS. Mappings `IceSkate` and `NordicSki`; a stored automatic mapping to `other` moves, a user's stays. One week group `winter` in `group_of` and `weekGroup`. Token `--sport-winter: #d3e4f0`. Speed, not pace. Heart rate drives targets and load.

### D14. Agents
Implementer model per group is in tasks.md: Haiku for mechanical groups, Sonnet otherwise. Reviewer: Opus for groups 5, 8, 9 and 10, Sonnet for the rest. Groups of one wave overlap at most in small additions and may run in worktrees.

## Risks / Trade-offs

- [Garmin's token answer differs from expectation, or the API changes] -> fixtures first; Garmin is optional and isolated.
- [The Garmin key expires after at most a year] -> Settings says "Garmin key rejected or expired".
- [Readiness looks more exact than it is] -> parts are shown, missing data marks it provisional, weights sit in one table.
- [View transitions fight page tests or scroll restoration] -> feature-detected, absent in happy-dom.
- [Calendar entries lag behind the plan] -> stated in Settings; the phone decides how often it refreshes.

## Migration Plan

Three additive migrations (`0020` winter sports, `0021` Garmin, `0022` check-in and place), created in this order by groups 4, 9 and 10. Back up, deploy, add `TB_GARMIN_API_KEY` to the server's root `.env`. Rollback: the former image with the backup.
