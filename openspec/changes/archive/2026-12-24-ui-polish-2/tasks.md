# Tasks

## 1. Date range picker (items 3, 7)

- [x] 1.1 Reproduce the off-screen popover in a real browser (dev server, Stats and Health, 1280 px and 360 px) and note the root cause with the measured rects in the task note (design D2). Note: headless Chromium, stubbed API: at 1280 and 360 px the popover was inside (1000..1272 of 1280; 16..288 of 360); at 768-1017 px Stats had scrollWidth 1017 > clientWidth: the Weekly table (16 grid columns, min 2.6rem) overflowed and widened the page. Fixed with a scrollable table and minmax(0, 1fr) tracks, plus the portal and visual-viewport clamp
- [x] 1.2 Fix the cause in `DateRangePicker.svelte` (portal on `document.body`, clamp to the visible viewport on both edges, place after layout, re-place on resize and size change; fix any Stats/Health horizontal overflow). Tests first: `spec: app-shell / Date range picker within the viewport / Trigger at the right edge`, `/ Phone viewport`, `/ Scrollbar shown` (mocked rects, `innerWidth`, `clientWidth`, `visualViewport`). Verify with the frontend gates
- [x] 1.3 Fixed trigger width fitting the longest label. Test: `spec: app-shell / Fixed date range trigger width / Fixed trigger width` (the trigger has the fixed-width class or style for both a short and a long label); existing Activities filter tests still pass. Verify with the frontend gates

## 2. Stats: animations, weekly table, sport split (items 1, 2, 4)

- [x] 2.1 `zoomTo` tweens the y scales with the x window and keeps the final y range (design D3). Unit tests in the chart-style tests: y scale set on intermediate frames, no y change after the last frame, immediate under reduced motion. Name: `spec: app-shell / Data changes animate in place / Bars grow to new values` and `/ Reduced motion`. Verify with the frontend gates
- [x] 2.2 Threshold cards: persisting cards zoom, leaving and new cards fade; sport split segments transition width, rows `animate:flip` and fade; weekly volume bars that come or go fade (design D1, D4). Tests: `spec: stats / Smooth range change on Stats / Every section animates` (same chart instance zoomed, segment width updated in place, transition classes present); existing `/ No flash on range change`, `/ Charts animate`, `/ Reduced motion on Stats` still pass. Verify with the frontend gates
- [x] 2.3 Weekly table: tweened numbers via `svelte/motion` `Tween`, tint `background-color` transition, rows fade, phone share bar width transition; `hms` for zone cells; larger gap between Ascent and Z1 (design D4). Tests: `spec: stats / Smooth group change in the weekly table / Pick a group smoothly`, `/ Reduced motion on group change`; `spec: stats / Zone heat cells / Seconds in zone cells` (plus an `hms` unit test), `/ Gap before the zones` (gap class on the Z1 column); existing table tests still pass. Verify with the frontend gates
- [x] 2.4 Sport split values grouped with their units, larger gap and separator between groups (design D4). Test: `spec: stats / Sport split value grouping / Values grouped with their units` (each value in one group element, nbsp inside); existing Two groups, Group without distance, Row hierarchy still pass. Verify with the frontend gates

## 3. Health animations (item 1)

- [x] 3.1 In the browser, list which Health charts and headlines still jump on a range change, then make each animate through `zoomTo` (both axes) without a rebuild-induced jump; tween the headline values (design D5). Tests: `spec: health / Smooth range change on Health / Bar charts animate` (sleep, steps and floors charts zoomed in place, y scale tweened); existing `/ No flash on range change`, `/ Charts zoom out`, `/ Reduced motion on Health` still pass. Verify with the frontend gates

## 4. Activity detail appears with its map (item 6)

- [x] 4.1 `ActivityMap` `onready` (maplibre `load` and `error`); detail page `ready` gate with hidden content under the skeleton, 5 s timeout, failures release the gate (design D6). Tests first: `spec: activity-log / Detail shown with its map / Detail waits for the map`, `/ Everything at once`, `/ No track, no wait`, `/ Map fails`, `/ Map slow to load` (fake timers); `spec: app-shell / Skeleton placeholders / Activity detail loading` and `/ Charts load after the detail` updated; existing detail tests still pass. Verify with the frontend gates

## 5. Final check

- [x] 5.1 Full gates from CLAUDE.md and `grep -rn "spec: app-shell / Date range picker\|Fixed date range trigger width\|Data changes animate in place\|Smooth group change\|Seconds in zone cells\|Gap before the zones\|Values grouped with their units\|Every section animates\|Bar charts animate\|Detail shown with its map" frontend/src`. manual (not verified by the agent): Stats and Health picker opened at 1280 px and 360 px stays inside the screen and the trigger keeps its width across ranges; switching Stats and Health ranges animates every chart, axes included, with no jump at the end; weekly table group switch animates; zone cells read h:mm:ss with a visible gap after Ascent; sport split reads "67%  ·  30 km  ·  5 sessions"; a GPS activity detail appears in one go with its map, an indoor one at once (manual items to be checked by the user)
