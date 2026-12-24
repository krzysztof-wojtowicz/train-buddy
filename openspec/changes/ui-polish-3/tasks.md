# Tasks

## 1. Navigation icons and Stats presets (items 2, 4)

- [x] 1.1 Icons: `dashboard` becomes the tiles glyph, and the old bars glyph is `stats` (the Stats entry already uses `stats`; check it differs from `dashboard` and the nav still renders both). Test: `spec: app-shell / Top-level navigation / Distinct dashboard and stats icons`. Verify with the frontend gates
- [x] 1.2 Presets 30 days (default), 90 days, 1 year (design D3). Update `lib/stats.ts`, the Stats page and their tests; tests first: `spec: stats / Stats screen range / Default range`, `/ Pick one year`, `/ Pick 90 days`. Verify with the frontend gates

## 2. Weekly table (item 3)

- [x] 2.1 Always seven zone columns, narrower Week column, phone Time of the picked group (design D4). Tests first: `spec: stats / Weekly table / Always seven zones`, `/ Phone time of the picked group`. Verify with the frontend gates

## 3. Range zoom (item 1)

- [x] 3.1 Reproduce the missing threshold-chart zoom in a browser, fix it (design D1). Note: root cause was `WellnessChart` rebuilding its plot whenever the parent re-created the `label` prop (ThresholdCards passes `c.view.label` from a new object each load); a derived label stops it. Test: `spec: stats / Smooth range change on Stats / Threshold charts zoom` (same chart instance receives new data, not remounted). Verify with the frontend gates
- [x] 3.2 Weekly volume zoom with absolutely positioned bars and labels (design D2). Tests: `spec: stats / Smooth range change on Stats / Weekly volume zooms` (persisting bar keeps its element, its left/width change), existing weekly volume tests still pass. Verify with the frontend gates

## 4. Final check

- [x] 4.1 Full gates from CLAUDE.md. manual: Stats threshold charts and Weekly volume zoom when switching 30 days / 90 days / 1 year; navigation shows tiles for Dashboard and bars for Stats; Weekly table shows Z1-Z7 and the phone Time follows the picked sport
