# Design

## Context

See proposal.md - Why. Causes found in a read-only audit in headless Chromium at 402x874 and 874x402:

- `Dialog` scrolls as a whole, and its inner grids (`form`, `.pick`, `.builder`, `.editor`) have `1fr` or implicit columns, so content sets the width: the workout dialog is 362 px wide with 408 px of content after a step is opened, 452 px inside a repeat.
- `showModal()` makes the page inert but not unscrollable, and focuses the first control (the date button).
- `SportPicker`, `OptionPicker`, `WeekPicker`, `ZonePicker` and `DateRangePicker` each have their own popover code. The sport list on Activities ends at 870 px, the navigation starts at 778 px.
- `lib/anchor.ts` corrects the scroll position in every frame for 220 ms against a 200 ms height animation, then scrolls smoothly: three movements.
- uPlot handles a mouse only.

Reference devices: MacBook Pro 14" (1512x982 CSS px) and iPhone 18 Pro (402x874 and 874x402 CSS px, assumed; the exact size does not change the design). "Phone" below means `(max-width: 767px), (max-height: 480px)`, so it includes an iPhone on its side.

## Goals / Non-Goals

**Goals:** fix each cause in the shared part, so that every screen gets it; no new dependency.

**Non-Goals:** native selects or date inputs; swipe-to-close gestures; a separate mobile UI; page zoom changes.

## Decisions

### D1. Dialog
`Dialog` becomes a flex column: header, body, footer. Only the body scrolls (`overflow: auto; overscroll-behavior: contain; min-height: 0`). Desktop: `width: min(30rem, 92vw)`, `max-height: 92dvh`. Phone: full width, attached to the bottom, top corners rounded, `max-height: calc(100dvh - env(safe-area-inset-top) - 0.5rem)`, footer padded by the bottom safe area. A `tall` prop makes the phone height fixed at that maximum; the workout dialog uses it, so adding a step never resizes the window.

Every grid in a dialog uses `minmax(0, 1fr)`; text that can be long ellipsizes. The width is decided by the dialog alone.

### D2. The page behind
`html:has(dialog[open]) { overflow: hidden }` with `scrollbar-gutter: stable` from 768 px, so a desktop page does not shift sideways. Clicks are already blocked by `showModal()`. Alternative: `position: fixed` on the body with a restored scroll position. Kept as the fallback if Safari still scrolls (task 7.3): it touches every scroll listener.

### D3. Focus on opening
The `<dialog>` element itself gets `tabindex="-1"` and `autofocus`, so it takes focus instead of its first control, without a ring. Tab moves to the first control; the trap, Escape and the return of focus stay as they are. The delete confirmation, the event, goal and activity dialogs use the same `Dialog` and need nothing of their own.

Popovers: opened by pointer, the list container takes focus and no option is highlighted beyond the selected mark; ArrowDown goes to the selected option or the first. Opened by keyboard, the selected option takes focus as today. The phone menu keeps its rule.

### D4. One layer for option lists
New `lib/ui/Popover.svelte`: an element with `popover="auto"`, rendered where it is used. The browser's top layer puts it above dialogs and the navigation and outside every clipping ancestor; light dismiss and Escape are built in, and Escape closes the popover before the dialog. The five pickers keep their options and keys and drop their own positioning, outside-press and portal code.

- Desktop: placed by one function from the trigger's rectangle: below, or above when there is more room there, clamped 8 px inside the viewport, at least as wide as the trigger. It closes when the page scrolls, not when the list does.
- Phone: a bottom sheet, `max-height: 70dvh` (85dvh when the viewport is lower than 480 px), a title line, options at least 44 px high, its own scrolling with `overscroll-behavior: contain`, padded by the bottom safe area, with a dimmed backdrop. The page behind is locked as in D2 (`:has(.sheet:popover-open)`).

The templates menu of the workout dialog uses it too. happy-dom has no Popover API: the test setup adds `showPopover`, `hidePopover` and the `toggle` event. Alternative: native `<select>` on the phone. Rejected: no icons, no family headers, and the user asked for the app's own list.

### D5. Phone navigation
Below 768 px the bar is attached to the left, right and bottom edges, with a top border and no radius. Items are 2.75rem high (the smallest comfortable target). Its bottom padding is `max(0px, env(safe-area-inset-bottom) - 0.75rem)`: the home indicator needs less room than the 34 px iOS reserves, so the bar is about 66 px high instead of a card ending 42 px above the edge. `--bar-height` follows, and `main` keeps its end clear. The menu grows upwards out of the bar. `main` also gets `env(safe-area-inset-top)`. From 768 px, an iPhone on its side included, the sidebar stays.

### D6. Hover only where it exists
Every `:hover` rule moves inside `@media (hover: hover)`. A test reads all `.svelte` and `.css` files and fails on a `:hover` outside such a block, so it stays that way. `mouseenter` handlers become `pointerenter` and ignore `pointerType === 'touch'`. Pressed feedback stays on `:active`. Rows of the laps card get a press instead: it shades that segment, a second press or another row ends it.

### D7. Charts under a finger
One uPlot plugin in `lib/chart-style.ts`, used by all uPlot charts, because all of them already share `cursor()`:

- the plot has `touch-action: pan-y`, so the browser scrolls on a vertical drag and sends `pointercancel`, which clears the cursor;
- touch `pointerdown` and `pointermove` call `setCursor` at the finger, with pointer capture, so the finger may leave the plot;
- after lifting the finger the cursor stays, so the values can be read; a press outside the chart clears it.

`WeeklyVolume` and `ActivityHeatmap` are not uPlot: the same gestures there pick the bar or square under the finger. In the heatmap a press on a square still opens the day only through its existing link rule. Alternative: long press to start. Rejected: slower, and iOS uses it for selection.

### D8. Planner list
The first request is `listPlanWeeks(active, FIRST)`. "Load earlier weeks" adds the 4 weeks before the first one, in place, as today. The skeleton uses the same grid classes as `WeekRow` (extracted to one place), with one full week and compact weeks after it, in the shape of the current width.

### D9. Switching the active week
- Below 1100 px: the sizes change at once, without a height animation; in the same frame, before paint, the scroll is corrected once so that the pressed header stays where it was. The new tiles fade in over 150 ms. If the week does not fit, one smooth scroll brings its header to the top.
- From 1100 px the 200 ms animation stays: there the correction is small and was not reported.
- Every scroll target uses `scroll-margin-top: calc(1rem + env(safe-area-inset-top))`, and the list has `overflow-anchor: none`, so the browser does not correct a second time.

Per-frame corrections are the wrong tool on iOS: a `scrollBy` during momentum scrolling is dropped or stops it.

### D10. Workout dialog on a phone
Date and sport stay in one row of equal halves, names ellipsized. An open step stacks its editor: type, length, target, each on its own full-width row, with paired fields (from, to) side by side. A repeat's inner indent shrinks to `--space-2`. `Segmented` gets equal `minmax(0, 1fr)` parts and may wrap into rows; its marker moves in both directions. Row buttons (up, down, remove) are 44 px high. When a step is moved or opened, its row is kept in view inside the body with one `scrollIntoView({ block: 'nearest' })`.

### D11. Dashboard header
The range toggle is rendered from the start, disabled until the chart data arrives, and hidden only when the page turns out to be empty or failed. "Today" and the title therefore never move.

## Risks / Trade-offs

- [Safari scrolls the page behind anyway, above all with the keyboard open] -> fallback in D2; checked on the device by the user in 7.3.
- [The bar sits closer to the home indicator than iOS suggests] -> items stay above the indicator; one number to change.
- [happy-dom knows no top layer, layout or touch] -> behaviour is unit-tested, geometry is measured in Chromium with touch emulation in group 7, the rest on the phone.
- [Instant week change on a phone feels abrupt] -> the fade; the alternative was the reported jumping.
