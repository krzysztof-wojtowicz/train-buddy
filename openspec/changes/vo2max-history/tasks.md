# Tasks

## 1. History endpoint

- [x] 1.1 `GET /performance/vo2max` (design D1, D2); verify with API tests for "All years", "Both sources on a day", "Only intervals.icu on a day", "Zero in history" and "No readings"

## 2. Chart helpers

- [x] 2.1 Pure function for breaks over 90 days and lone readings in `chart-scales.ts` (design D4); verify with unit tests for "Days without a reading", "Long break" and "Single reading"
- [x] 2.2 Two-year step in the shared date axis (design D7); verify with a unit test that a two-year step is labelled with years and that month labels name each new year, and that the existing axis tests pass unchanged

## 3. Card

- [x] 3.1 API function and types, `Vo2maxHistory.svelte` and `Vo2maxChart.svelte` with legend, placed below the Performance card (design D3, D5, D6); verify with tests for "Two sports", "Only running", "Pick a reading", "No history" and "History cannot be loaded"
- [x] 3.2 The card's own range toggle (design D1, D5); verify with tests for "All at first", "Last month", "One year", "Page range changed" and "Range without a reading"

## 4. Integration check

- [x] 4.1 Check the card in a browser at 390 px and 1280 px with made-up readings over seven years in a throwaway database: "Years on a phone", all three ranges, both gap cases, the zoom between the ranges, no horizontal scrolling; note the result here. Result on 2026-12-31 with 860 running and 7 cycling readings: at 1501 px and 390 px no horizontal scrolling; on the phone the axis reads 2021, 2023, 2025; a 69-day break is joined, 340 and 98 days are gaps, the lone reading is a dot; the ranges zoom on the same plot. Found and fixed: half-year steps showed no year (design D7)
- [x] 4.2 Run all quality gates of `CLAUDE.md` after the last edit; verify that all pass

## Workflow follow-up

- Archive the change after the user has tried it.
- The full history shows on the Raspberry Pi once the Garmin export is imported there.
