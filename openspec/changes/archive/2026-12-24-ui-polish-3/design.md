# Design

## Context

- `WellnessChart` already zooms through `zoomTo` when `dates`/`values` change; Health and the Dashboard animate. Stats feeds it the same way, so the missing zoom is verified in a browser first (D1).
- Weekly volume is DOM bars in a flex row with a CSS height transition; a flex row cannot animate a change in bar count.
- Stats presets use whole weeks (Monday to Sunday); Health uses the last N days ending today.

## Decisions

### D1. Threshold charts
Reproduce the missing zoom in headless Chromium with a stubbed API (both a preset change and a custom range). Fix what shows; the likely causes are the card remounting or `zoomTo` bailing out. Cards that persist must keep one chart instance.

### D2. Weekly volume zooms with CSS
Keep the DOM bars (tooltip, toggle transition, rotated labels stay as they are). Position each bar and its axis label absolutely at `left = index / n`, `width = 1 / n` of the chart; persisting bars (keyed by week) transition `left` and `width` (about 300 ms, none under reduced motion), new bars fade in and leaving bars fade out. A range change then zooms the bars like an x-axis zoom. Chosen over uPlot stacked bars to keep the loved height transition and the existing markup.

### D3. Presets
`PRESETS` become 30/90/365 days with `presetRange(days, today) = { from: today - days + 1, to: today }`, the same as Health. The stats API already returns the weeks overlapping `from..to`.

### D4. Weekly table
The zone count is the constant 7 (`--zone-1..7` exist). The Week column is `2.6rem`. On the phone the Time cell shows the picked group's time (`g.moving_time_s`), which equals the total for All; the group-time desktop column stays.

### D5. Icons
`stats` keeps its bars path; the `dashboard` path becomes four rounded tiles (`M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z`) in the same stroke style, so the nav (`dashboard`/`stats`) needs no change.
