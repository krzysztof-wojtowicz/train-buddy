# Design

## Context

- `DateRangePicker.svelte` positions a `position: fixed` popover from `trigger.getBoundingClientRect()` and clamps `left` with `innerWidth - w - 8`. The previous fix (measure, then clamp) did not cure the bug the user sees on Stats and Health, so the cause lies elsewhere. Candidates not yet ruled out: a page that overflows horizontally (layout viewport wider than the visible one, e.g. `1fr` grid tracks holding wide content), `innerWidth` counting the scrollbar, a `position: fixed` popover whose containing block is not the viewport (an ancestor with `transform`, `filter`, `contain` or `container-type`), and placement measured before the popover's final size.
- `zoomTo` (`lib/chart-style.ts`) animates only the x window; the y scale is recomputed by the final `setData`, so charts snap vertically when the animation ends. Bar charts (sleep, steps, floors) and threshold cards use the same path. Threshold cards appear or disappear when a series has no values in the new range.
- Weekly volume bars are DOM elements with a CSS `height` transition (300 ms): the reference UX.
- `WeeklyTable` swaps every value at once on a range or group change; zone cells use `hm` (h:mm).
- `SportSplit` `.meta` puts percent, distance and sessions in one flex row with one `gap`, so the space between a number and its unit looks like the space between groups.
- Activity detail shows header and summary as soon as the detail is in, and the map arrives later in its slot; the user still sees a shift.

## Goals / Non-Goals

**Goals:** fix the picker at its root cause with a regression test; one animation rule for every data change on Stats and Health; a detail page that appears once, complete.

**Non-Goals:** no new chart or animation library; no change to Dashboard charts beyond the shared `zoomTo` improvement; no backend change.

## Decisions

### D1. Data changes animate in place (design principle)
Every data change on a chart or table animates from the old state to the new one in about 300 ms, ease-out, like the Weekly volume bars: shapes (bar heights and widths, scale windows) and numbers tween; colors and tints transition; elements that come or go fade. Nothing swaps abruptly, nothing flashes. Under `prefers-reduced-motion: reduce` every change is immediate. This is the standard for new screens too (recorded as the app-shell requirement "Data changes animate in place").

### D2. Date range picker: reproduce, then fix the cause
First reproduce in a real browser (dev server, Stats and Health, 1280 px and 360 px) and record the trigger and popover rects, `innerWidth`, `documentElement.clientWidth` and `scrollWidth`. Then fix what the measurements show; the expected shape of the fix:
- Render the popover in a portal on `document.body`, so no ancestor can become its containing block or clip it.
- Clamp against the visible viewport: `visualViewport` (width, offsetLeft) when present, else `documentElement.clientWidth` (excludes the scrollbar); clamp both edges (`left >= 8`, `left + w <= vw - 8`).
- Place after the popover is laid out at its final position (`tick` then measure), and re-place on resize and when its size changes (`ResizeObserver`).
- If Stats or Health overflow horizontally, fix that too (`minmax(0, 1fr)` tracks, `min-width: 0`).
The trigger gets a fixed width that fits the longest label ("28 Dec 2025 – 24 Dec 2026"), tabular numbers, ellipsis as a safety net. Tests mock `getBoundingClientRect`, `innerWidth`, `clientWidth` and `visualViewport`, including a page with a scrollbar and a horizontally scrolled document, and assert the popover rect stays 8 px inside.

### D3. `zoomTo` tweens both axes
`zoomTo` also tweens each y scale from its current range to the target range of the new data (computed with the scale's own range function over the target window), in the same frame loop, and the final `setData` keeps that y range, so nothing snaps at the end. Charts that rebuild (band presence flips) keep the rebuild but start from the previous scale windows where possible. Threshold cards that stay keep their chart and zoom; a card that leaves fades out and a new one fades in (D1).

### D4. Stats sections
- Sport split: stack segments transition `width`; rows keyed by group with `animate:flip` and fade in/out; `.meta` groups each value as one unit (`67%`, `30 km`, `5 sessions`, no break inside) with `gap: var(--space-3)` between the groups and a muted `·` separator.
- Weekly table: one small `TweenNum`-style helper (Svelte `Tween` from `svelte/motion`, 300 ms, `cubicOut`, `duration: 0` under reduced motion) used for the numeric cells that change with the range or group (time, share, distance, ascent, zone seconds); zone tints transition `background-color`; rows keyed by week fade in/out; the phone zone share bar transitions `width`. Zone cells use a new `hms` (h:mm:ss). A larger column gap (`var(--space-4)`) between Ascent and Z1.
- Weekly volume: already the reference; bars that come or go on a range change fade, so the set change does not jump.

### D5. Health charts
All five cards go through the improved `zoomTo` (D3): HRV and resting HR lines and bands, sleep paired bars, steps and floors bars and their average lines. Headline values tween like the table numbers. Verified per chart in the browser, since each card may take a slightly different code path (rebuild on band flip, bar paths).

### D6. Activity detail appears with its map
A `ready` flag: true when the detail is in and either the recording cannot have a map (`!has_streams`, sport without GPS, streams without position) or the map reports ready, or the streams or the map module failed, or a 5 s safety timeout passed. `ActivityMap` gets an `onready` callback fired on maplibre `load` and on `error`. Until `ready`, the page keeps the full detail skeleton on screen and renders the loaded content underneath with `visibility: hidden` (absolutely positioned over the same area), so the map has a real size and can load; on `ready` the skeleton is removed and the content becomes visible in one frame. Charts that load later keep their own placeholders in their slots.

## Risks / Trade-offs

- Tweening many table cells costs some CPU on a 1-year range (52 rows): acceptable at 300 ms; fall back to a crossfade if it stutters in the browser check.
- Holding the detail until the map loads makes GPS activities appear later; the 5 s timeout bounds it.
- The picker root cause is only confirmed in the browser; jsdom tests guard the placement math, not real layout.
