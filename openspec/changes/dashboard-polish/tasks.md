# Tasks

## 1. Wellness history refresh (spec: intervals-sync / Daily wellness history refresh)

- [x] 1.1 Add the nullable `SyncState.wellness_refreshed_at` column with an Alembic migration (design D7). Verify that `uv run pytest -q` passes, including the existing migration and schema tests, and that a fresh database has the column
- [x] 1.2 Implement `SyncService.refresh_wellness()` and call it from `run()` after `fetch_pending` (design D7). Write the tests first in `tests/unit/test_sync_service.py` with recorded wellness fixtures and an injected clock: Late wellness upload is picked up, At most once a day, Not before backfill, Failed refresh is retried. Verify with the backend gates

## 2. Shared chart look (spec: app-shell / Chart style; dashboard / Fitness chart, Animated range change)

- [x] 2.1 `chart-style.ts`: fix the cursor dot color (resolve a function stroke), set size 10, filled, with no dot on bar series. Add `dateAxis()`, `dateSeries()` and `reveal()` (design D3). Write tests first in `chart-style.test.ts`: the dot color for a function stroke (regression), no time of day at day, month and year scale, and `reveal` skipped under reduced motion. Verify with vitest
- [x] 2.2 Use `dateAxis`, `dateSeries` and `reveal` in `FitnessChart.svelte` and `WellnessChart.svelte`. `StreamCharts` keeps its time axis and gets the dot fix through `cursor()`. Verify with page tests: Hover (one dot per line series in its color), Dates without time, Range change animates (`animate` called after new data), Reduced motion (not called), Isolated value and Idle chart stay green

## 3. Segmented marker (spec: app-shell / Shared single-choice toggle)

- [x] 3.1 Replace the `button.on` background in `Segmented.svelte` with a measured sliding `.thumb` that stretches in the direction of travel, has no transition on first paint, is hidden when cleared and is static under reduced motion (design D4). Verify with `ui.test.ts`: Pick a chart range stays green, Cleared selection (no visible thumb), `aria-pressed` follows the selection. Marker slides is `manual: app-shell / Shared single-choice toggle / Marker slides`, checked in 9.2

## 4. Dashboard top: tiles, header toggle, metric cards (spec: dashboard / Colored form changes, Page-wide range toggle, Current form, Wellness trends, Latest wellness value)

- [x] 4.1 Add `changeTone` and `weekAgo` to `form.ts` with `FATIGUE_RAMP = 10` (design D1). Write the tests first in `form.test.ts`, covering every scenario of Colored form changes. Verify with vitest
- [x] 4.2 Header row with the title and range toggle, and the overview grid with smaller tiles (column from 768 px, row below), changes colored by `changeTone` (design D2). Verify with page tests: Toggle in the header, Fitness rises, Fatigue ramps sharply, Form moves deeper into high risk (token on the change element), and Today's values, Change against last week and Form zone stay green
- [x] 4.3 Add `src/lib/metrics.ts` (`METRICS`) and `MetricCard.svelte`, and render the wellness cards from the list (design D5). Verify with page tests: Latest value shown, Latest value follows the range, Gaps in wellness and Measure never recorded stay green, and one card per `METRICS` entry

## 5. Week card and picker (spec: dashboard / Week totals by sport, Sport-colored week load, Week picker)

- [x] 5.1 Add `weekLabel` and the Monday helpers to `locale.ts` (design D6). Write the tests first in `locale.test.ts`: "This week", "Last week" and a date range, across a month and a year boundary. Verify with vitest
- [x] 5.2 Build `src/lib/ui/WeekPicker.svelte` (arrows, trigger, keyboard listbox of 12 weeks, outside click and Escape) (design D6). Verify with component tests: Previous week by arrow, No week after the current one, Pick from the list, Close by keyboard
- [x] 5.3 Replace the 8-week list with the week card on the page, load one week per selection with stale-response protection and an error message, and remove the legend and column header (design D6). Verify with page tests: Last week by default (fake clock on Wednesday 23 Dec 2026), Week without training, Segments by family, Week without load, Sport rows carry family color. Delete the Recent weeks listed and Legend lists present families tests

## 6. Chart motion, legend and lines (spec: app-shell / Smooth chart cursor, Stable chart legend, Chart style; dashboard / Animated range change)

- [x] 6.1 Thicker lines (`line()` width 2.25), the compact fixed-width legend and the cursor glide in `tokens.css` (design D10, D11). Verify with tests: a `line()` width test, Hover and Isolated value stay green. Dots glide and Legend stay put are `manual: app-shell / Smooth chart cursor / Dots glide` and `manual: app-shell / Stable chart legend / Legend stays put`, checked in 9.2
- [x] 6.2 Keep one uPlot instance per chart and add `zoomTo`, `lerpWindow` and the easing to `chart-style.ts`. Use them in `FitnessChart` and `WellnessChart`, and remove `reveal()` and its tests (design D9). Write the tests first: `lerpWindow` and the easing (unit), then `zoomTo` with mocked uPlot and a fake `requestAnimationFrame`: Range grows zooms out (the window widens through intermediate `setScale` calls), Range shrinks zooms in (the longer data is kept until the end, then `setData(next)`), Reduced motion (only `setData`), and a range picked mid-animation cancels the previous loop. Rename the old Range change animates tests. Verify with the frontend gates

## 7. Tiles and resize (spec: dashboard / Current form, Dashboard refits on resize, Dashboard on a phone)

- [x] 7.1 Tiles with the larger value and the change plus "vs 7d" to its right, wrapping on narrow tiles. Set the tile column to 11rem (design D12). Verify with page tests: Change reference shown ("vs 7d" inside the value row next to the value), while Today's values, Change against last week, No change, No entry a week ago and the change-tone tests stay green
- [x] 7.2 Refit on resize: `minmax(0, 1fr)` tracks, `min-width: 0` on cards and chart wrappers, and a `ResizeObserver` `setSize` in every chart (design D13). Verify with a test that WellnessChart calls `setSize` when its `ResizeObserver` fires with a smaller width. Window gets narrower is `manual: dashboard / Dashboard refits on resize / Window gets narrower`, checked in 9.2

## 8. Week picker fixes (spec: dashboard / Stable week picker)

- [x] 8.1 Centered arrow icons, a fixed-width trigger, and a list that opens above when there is no room below and has `max-height: 60vh` (design D14). Verify with component tests: List stays on screen (stub `getBoundingClientRect` and `innerHeight`, the list gets the "above" placement). The fixed trigger width is CSS only and is covered by the manual check below. Arrows stay in place is `manual: dashboard / Stable week picker / Arrows stay in place`, checked in 9.2

## 9. Integration check

- [x] 9.1 Run all backend and frontend gates and `npm run build`. Verify with the command output
- [ ] 9.2 Visual check in a browser on real data, at desktop width and at 390 px: Phone viewport, Desktop tile column, Desktop wellness row, Window gets narrower, Marker slides (range, feel and RPE toggles), zoom in and out at all three ranges, Dots glide, Legend stays put, filled hover dots on dashboard and activity charts, dates without time, the week picker by mouse and keyboard, Arrows stay in place, List stays on screen. Verify by listing each manual scenario as checked in the group report

## Workflow follow-up

- Validate with `openspec validate dashboard-polish --strict`, then archive and sync the `dashboard`, `app-shell` and `intervals-sync` specs.
