# Tasks

## 1. Stream channels spike and data model (spec: training-data / Activity streams, Recording device, Hidden flag is user data; intervals-sync / Extended stream channels)

- [ ] 1.1 Spike (design D4): record one real `streams.json` response of a Garmin run with the current types plus `grade_smooth`, `gap`, `stance_time`, `stance_time_balance`, `vertical_oscillation`, `vertical_ratio`, `step_length`. Anonymize it as `backend/tests/fixtures/intervals/streams_run_dynamics.json` (trim to about 300 samples, shift lat/lng) and document it in the fixtures README. Write down in design.md D4 whether a GAP stream exists and the confirmed units. Verify: the fixture file exists and D4 states the outcome
- [x] 1.2 Migration `0011_activities_rework` with every column and table from design D1. Fill `device_name`/`device_kind` from `raw_json`. Add the ORM fields in `domain/training.py`. Bump the head revision in the migration tests. Write tests first: the migration fills the device of existing activities from raw, and new columns default to visible / `streams_version = 0`. Verify with the backend gates
- [x] 1.3 `device_from_payload` plus `activity_from_payload` filling the device (design D3). Write tests first: Watch, Bike computer, Zwift, Unknown device. Verify with the backend gates
- [ ] 1.4 Extend `STREAM_TYPES`, `_STREAM_TYPES` and `CHANNELS` with the new channels per the 1.1 outcome. Write tests first against `streams_run_dynamics.json`: Run with running dynamics, Run streams with running dynamics (the request asks for the new types), Channels the source lacks. Ride with power and Indoor workout without GPS stay green. Verify with the backend gates

## 2. Streams refresh, laps and thumbnails (spec: intervals-sync / Streams refreshed when channels are added; training-data / Laps from the original file, Track thumbnail kept as derived data, Hidden flag is user data; activity-analysis / Laps API (storage side))

- [x] 2.1 `STREAM_CHANNELS_VERSION`, `streams_version` set on save, and `refresh_streams` in `SyncService` run by the worker after `fetch_pending` (design D5). Write tests first with the recorded fixtures and a fake client: History refreshed once, Refresh resumes after restart, Refresh keeps user data. Verify with the backend gates
- [x] 2.2 Add `fitdecode` (runtime) and `fit-tool` (dev) with uv, plus a test helper that builds a FIT file with N laps (design D6). Verify: `uv run pytest -q` passes and the helper output decodes with fitdecode in a test
- [x] 2.3 `laps_from_fit` in `domain/training.py`, called from `store_details` and `rebuild_normalized`, with `laps_status` (design D6). Write tests first: Laps stored on import, Not a FIT file, Unreadable file, zero-duration laps dropped, and Rebuild from raw still equal. Verify with the backend gates
- [x] 2.4 `track_thumb` in `domain/training.py`, written whenever streams are saved (design D7). Write tests first: Thumbnail after streams arrive, Thumbnails recomputed, at most 64 points inside 96 x 64 with the aspect ratio kept, null samples skipped, no thumbnail without a position channel. Verify with the backend gates
- [x] 2.5 `fill_missing(session, data_dir)` called from `lifespan` after migrations, for laps (`laps_status IS NULL`) and missing thumbnails (design D6, D7). Write tests first: Existing activities filled on upgrade (laps), a second start does no work. Also test Rebuild keeps hidden. Verify with the backend gates

## 3. Activity API (spec: activity-log / Activity list API, Filter activities by sport, Filter activities by name and date, Track thumbnail in the list, Activity detail API, Hide an activity; activity-analysis / Zones API, Laps API; activity-feedback / removed requirement; training-load / Daily load, Weekly totals API)

- [x] 3.1 Hidden: `PUT /api/activities/{id}/hidden`, exclusion in the list/detail query and in `activity_rows` (design D2). Write tests first: Hide through the API, Unhide through the API, Hidden survives sync, Hidden activity not listed, Hidden activity not found, Hidden activity not counted, Hidden activity not in totals. Verify with the backend gates
- [x] 3.2 List filters: `q`, `from`, `to`, `family`, and the `casefold` SQL function in the engine `connect` hook (design D8). Write tests first: Filter by family, Unknown family in filter, Sport and family together, Name search ignores case (including a Polish letter), Date range includes both ends (local time across UTC midnight), Filters combine, Reversed range, and `%`/`_` in `q` matched literally. Existing sport filter scenarios stay green. Verify with the backend gates
- [x] 3.3 `track` on `ActivitySummary` from `activity_track_thumb` and removal of `has_feedback` from the API and `feedback.py` (design D7, D8). Write tests first: Thumbnail of a GPS run, No thumbnail indoors. Delete the "Source values only" and "Empty feedback saved" tests and their `spec:` tags. Verify with the backend gates
- [x] 3.4 `device`, `zones` (`zones_from_payload`) and `laps` on `ActivityDetail` (design D9). Write tests first: Activity found (device included), Heart-rate zones of a run, No power zones without power, Run with three laps, No FIT file, and power zone watts from `icu_ftp` without Sweet Spot. Verify with the backend gates

## 4. Shared UI components (spec: activity-log / Activity tiles, Sport filter picker, Date range and name filters on screen; activity-feedback / Feedback form on the detail screen (feel faces); dashboard / Last activity card)

- [ ] 4.1 API client types in `api.ts`: `listActivities` takes a filter object; `track`, `device`, `zones`, `laps` added; `has_feedback` removed; `hideActivity`. Metric tokens in `tokens.css` with contrast checks in `tokens.test.ts` (design D10). Verify with the frontend gates
- [ ] 4.2 `ui/ActivityTile.svelte`; `LastActivity` becomes a wrapper using `activity.track`; the Dashboard stops requesting streams and `trackPath` is removed (design D7, D10). Write tests first: Tile of a run, Tile without track. Dashboard Newest activity shown, Track thumbnail and No track stay green, with No track asserting that no streams request is made. Verify with the frontend gates
- [ ] 4.3 `ui/SportPicker.svelte` (design D10). Write component tests: grouped by family with icons, a family header selectable only with `families`, the "All sports" row only with `all`, keyboard open/arrow/Enter/Escape, opens above near the bottom edge. Verify with the frontend gates
- [ ] 4.4 `ui/DateRangePicker.svelte` (design D10). Write component tests: first click sets the start and the second the end, a second click before the start swaps them, Clear empties the value, month arrows, the label for a range and for "Any date". Verify with the frontend gates
- [ ] 4.5 `ui/FeelFace.svelte` and `ui/DeviceIcon.svelte` (design D3, D10). Write tests first: Feel face colors (feel 1 danger, feel 5 success, distinct mouth per value), one icon per device kind with `other` as fallback. Verify with the frontend gates

## 5. Activities screen (spec: activity-log / Activities screen, Activity tiles, Sport filter picker, Date range and name filters on screen, Filters kept in the URL; training-load / Training load on the activity screens)

- [ ] 5.1 Rewrite `routes/activities/+page.svelte`: filter bar (search debounced 250 ms, `DateRangePicker`, `SportPicker` with families and all), tile list, URL state, pagination reset with a stale-response guard (design D11). Write tests first: Browse the list, Load more, Filter on screen, Missing feedback marked (no marker), No activities, No match (with Clear filters), Pick a sport, Pick a family, Back to all, Pick a date range, Clear the range, Search by name, Reload keeps filters, Load shown in the list, No load shown. Verify with the frontend gates

## 6. Detail screen: header, summary, feedback, edit, map (spec: activity-log / Activity detail screen, Map of the track, Edit mode on the detail screen, Change the sport of one activity, Delete on the detail screen, Training load on the activity screens; activity-feedback / Feedback form on the detail screen)

- [ ] 6.1 Header (marker, icon, date, `DeviceIcon` and name, edit button) and the summary stats grid in the two-column layout (design D12). Write tests first: Open detail, Pace for running sports, Deep link to detail, Header of a run, Missing values omitted. Verify with the frontend gates
- [ ] 6.2 Read-only feedback (RPE n/10, `FeelFace`, comment, source marking) and edit mode with draft, Save, Cancel and sport picker with reset (design D12). Write tests first: Read-only by default, Enter edit mode, Cancel discards input, Prefilled from the source, Save on screen, Feel face colors, No comment, Change sport on screen, Feedback changes the shown load. Verify with the frontend gates
- [ ] 6.3 Delete with the two-step inline confirm, then hide and go to `/activities` (design D12). Write tests first: Delete after confirming, Delete not confirmed. Verify with the frontend gates
- [ ] 6.4 Map: `smoothTrack` in `streams.ts`, sport color prop, width 4, round joins (design D13). Write tests first: `smoothTrack` keeps the ends and the length and averages a zig-zag; Track in sport color (the map stub receives the family color); Activity with GPS and Activity without GPS stay green. Verify with the frontend gates

## 7. Activity analysis (spec: activity-analysis / all requirements; activity-log / removed Stream charts requirement)

- [ ] 7.1 `mainSeries` and `metricSeries` in `streams.ts`, plus distance x values and GAP per the D4 outcome (Minetti from velocity and grade if there is no stream) (design D4, D14, D15). Write unit tests first: only channels with data, pace for run family, run cadence x2, unit conversions for running dynamics, distance axis in km, GAP of flat ground equals pace. Verify with vitest
- [ ] 7.2 `ActivityChart.svelte` with `MetricToggle` chips, axis assignment, elevation area, `Segmented` Time | Distance; delete `StreamCharts.svelte` and its tests (design D14). Write tests first: Ride with all channels, Pace for a run, Metric without channel not offered, Default metrics, Turn a metric on, Turn a metric off, Two metrics shown, Four metrics shown, Switch to distance, Paused periods cut out, No distance channel. Verify with the frontend gates
- [ ] 7.3 `ZoneBars.svelte` and `LapsTable.svelte` in the two-column row below the chart (design D15). Write tests first: Heart-rate zones shown, Activity without zones, Laps shown, Single lap hidden, power column only with power. Verify with the frontend gates
- [ ] 7.4 `MetricChart.svelte` grid and the shared cursor key for all charts and the map (design D14, D15). Write tests first: Run with running dynamics, Ride shows cadence only, Nothing to show, Hover synchronizes charts and map, Details not downloaded yet (zones and laps still shown). Verify with the frontend gates

## 8. Integration check

- [ ] 8.1 Run the app against a copy of real data (`/run`) and check on desktop and at 360 px: Activities filters and tiles, a run's detail (device, zones, laps, running dynamics after refresh), a Zwift ride (power toggle, no running dynamics), an indoor session without GPS, hide then reload. Record the result in the task report, listing `manual:` scenarios. Verify: all gates pass in both `backend` and `frontend`

## Workflow follow-up

- Run `/orchestrate activities-rework` group by group.
- Archive the change and sync specs after review.
