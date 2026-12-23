# Design

## Context

See proposal.md for the list of issues. Relevant current state:

- Planner `more(true)` (`routes/planner/+page.svelte`) renders `rowSkeletons(MORE)` above the list while loading, then inserts the weeks and calls `window.scrollBy(0, scrollHeight - h)`. Chrome's scroll anchoring already compensates for content inserted above the viewport, so the manual correction is applied twice there; in Safari (no anchoring) the placeholder rows push the list down before the correction, so it jumps twice.
- `MonthCalendar.svelte` computes `cells = calendarDays(weeks, month, today, sports)` inside `show()`. The Dashboard passes `sports` as `[]` until `getSports` resolves, and nothing recomputes the cells when the prop changes, so every family resolves to `other` (gray) until the next `show()`.
- Activity detail: the loading skeleton puts a 220 px block under a one-column `.cols`; the loaded page puts the map in `.cols > .right` beside the summary from 768 px. Also, when the streams arrive before the lazily imported `ActivityMap` module, neither the map nor its placeholder is rendered for a moment.
- Stats and Health set their data to `null` on every range change, which swaps every section back to skeletons and recreates charts, so `zoomTo` (`lib/chart-style.ts`, used by the Dashboard's animated range change) never gets a chance to animate.
- `WellnessChart.svelte` draws one line series plus optional 7-day average and band, in `--primary`. `FitnessChart.svelte` already draws bars with `uPlot.paths.bars`.
- `DateRangePicker.svelte` clamps the popover's `left` with the popover's measured width, but measures it right after opening, before `pos` is applied; the fixed `width: 17rem` is also wider than a 360 px viewport minus margins on some layouts.
- The recovery endpoint already computes the resting HR SD in `window_stats` but discards it.

## Goals / Non-Goals

**Goals:**
- Fix each bug at its cause, with a regression test where the behaviour is observable in jsdom, and a manual browser check where it is pure layout.
- Reuse the existing chart building blocks (`WellnessChart`, `chart-style`, `zoomTo`, uPlot bars) for the Health cards.

**Non-Goals:**
- No new chart library, no new backend endpoint, no change to the wellness series payload.
- No general "stale-while-revalidate" data layer; each page keeps its own small loading logic.

## Decisions

### D1. Planner "Load earlier weeks": busy button and measured compensation
No placeholder rows above the list; the "Load earlier weeks" button shows its busy state (disabled, as in app-shell "Actions keep a busy button"). The week list gets `overflow-anchor: none`, so the browser never adjusts the scroll itself. Before inserting, record `top` of the first week row (`[data-week]`); after `await tick()`, `scrollBy(0, newTop - oldTop)`. Because the browser no longer anchors, the same code is exact in Chrome and Safari. Alternative considered: keep anchoring and drop the manual fix: rejected because Safari has no anchoring.
Test (bug 1): planner page test with mocked `getBoundingClientRect` on week rows: pressing the button renders no skeleton rows above the list and calls `scrollBy` once with exactly the inserted height; it names `spec: planner / Loading weeks / Load earlier weeks`.

### D2. Month calendar colors follow the sports prop
Keep the fetched plan weeks in state (`weeks`) and derive `cells = $derived(calendarDays(weeks ?? [], month, today, sports))`, so the dots recolor when `sports` arrives. `show()` only loads weeks. Test (bug 2): render `MonthCalendar` with `sports=[]`, resolve the weeks, then update the prop with the sports; the run dot uses `--sport-run`. Named `spec: dashboard / Calendar day dots / Done and planned days`.

### D3. Planner tiles between the breakpoints
Between 768 px and 1099 px the phone layout is used, but tiles inside a day row get too narrow. Fix in `WeekRow.svelte` and `WeekActivityTile.svelte`: every flex/grid child gets `min-width: 0`; names truncate with ellipsis (full name in `title`); the value line may wrap to a second line instead of overflowing; compact tiles in a day line wrap onto a second line rather than shrink below their minimum. Test: a week-row test pins the hooks (long name rendered in the truncating element with a `title`). Manual check at 780, 900, 1024 and 1099 px.

### D4. Map placeholder in the map's slot
The initial detail skeleton uses the same `.cols` markup as the loaded page, with a `.right` map placeholder when the activity may have a map (unknown yet, so the placeholder is shown on viewports where the map column exists). The loaded page shows the placeholder while `mapPending || (track && !MapView)`. The map and its placeholder share one height (a CSS custom property on `.right`). Test (bug 4): detail page test where streams with a position channel resolve but the map module import is pending: `.right` holds the placeholder; and the initial skeleton has its map placeholder inside `.cols .right`. Named `spec: app-shell / Content replaces its placeholder`.

### D5. Laps Plan view without totals
Delete the `.totals` paragraph and its styles from `LapsTable.svelte`; replace the existing totals test by one asserting no "Planned"/"Done" text.

### D6. Settings at in-between widths
The two-column grid from 768 px leaves each card ~350 px; the `dl` (`auto 1fr`) and long `Num` strings overflow. Make each card a size container (`container-type: inline-size`): below 22rem the `dl` stacks `dt` over `dd`; `dd` gets `min-width: 0; overflow-wrap: anywhere`; the family heading and chip list wrap. Manual check at 780, 900 and 1024 px; the existing Desktop/Phone column tests stay.

### D7. Zone chips in zone colors
Each chip gets `--z: var(--zone-N)` (N = position, 1-based) and is drawn with a left 3 px bar in `--z` and a background `color-mix(in srgb, var(--z) 18%, var(--surface-2))`, keeping the text in `--text` for contrast. Test asserts the inline variable per chip.

### D8. Settings gear as an icon button
Add an `icon` (square) variant to the shared button style rather than a one-off link style: `Button` accepts `href` and renders an `<a class="btn secondary icon">` then, 32x32 with the secondary border, so it matches other secondary buttons. The header `.title` uses `align-items: center` so the gear is centered with the `h1`. Test: the gear is a link to `/settings` with the shared button class and `aria-label="Settings"`.

### D9. Activities filter keeps the list
On a filter change, do not clear `items`. Request page one into a local variable, then assign `items` in one step when it arrives (dropping stale responses with the existing generation check). Skeleton tiles render only when `items` is empty and nothing has loaded yet (first load) or below the list for the next page. The list gets `aria-busy` while reloading. Test: type in the search with a deferred response: old tiles stay, no skeleton tile appears, then the new tiles replace them.

### D10. DateRangePicker inside the viewport
Measure after positioning: open, `await tick()`, read the popover size, then compute `left = clamp(8, t.right - width, innerWidth - width - 8)` (aligned to the trigger's right edge when that fits, since both pages put the trigger at the right) and the above/below choice; width becomes `min(17rem, 100vw - 16px)`. Recompute on `resize` while open. Test: unit test with mocked `innerWidth` and rects: trigger near the right edge gives a popover fully inside.

### D11. Stats: keep content, animate
Split first load from reload: `weeks`/`thresholds` are kept while a new range loads (a `loading` flag drives `aria-busy` only). Sections render skeletons only while their data is `null` (first load). Threshold cards are keyed by series kind so their `WellnessChart`s persist and `zoomTo` animates; `WeeklyVolume` bars are keyed by week start and their height uses a `transition: height 300ms` (none under reduced motion). The empty state is evaluated on the newest data only.

### D12. Weekly volume axis and hover strip
Below the bars, an axis row with one label per bar (`dayMonth(start)`), `writing-mode: vertical-rl; transform: rotate(180deg)` so they read bottom-up; with more than 26 bars every other label is shown (spacing kept, labels hidden visually but bars still labelled for assistive tech). The hover strip is a fixed-height flex row with `align-items: center`; it shows the date in muted text and the per-group values, which now get the full width.

### D13. Sport split and weekly table typography
Sport split rows reuse the Dashboard week card's sport row pattern (marker, label in `--text`, time as `Num` primary, share/distance/sessions in `--text-sm` `--muted`), with spacing from tokens. Weekly table: one header rule `th { text-align: inherit; vertical-align: bottom }` and a `num` class on numeric `th` and `td` (`text-align: right`), so headers match their columns. Stats page header gets `margin-bottom: var(--space-4)` (bug 16). Tests: the existing Two groups test plus a class check for the muted secondary values; a table test asserts numeric headers carry the `num` class.

### D14. Health: five metric cards
`routes/health/+page.svelte` renders five `Card`s from a small per-metric config in `lib/metrics.ts`: headline (existing tile markup moved as is) and chart. Charts:
- HRV and Resting HR: `WellnessChart` gains a `color` prop (default `--primary`); passed `--metric-hr`. Band from the recovery baseline (`hrv_mean_60d ± hrv_sd_60d`, `rhr_mean_60d ± rhr_sd_60d`).
- Steps, Floors: `WellnessChart` gains `kind: 'line' | 'bars'`; bars use `uPlot.paths.bars` in the given color (`--chart-2` blue, `--chart-3` green) with the 7-day average line in `--muted`.
- Sleep: a new `SleepChart.svelte` (uPlot, chart-style helpers) with two bar series offset side by side (`paths.bars({ size: [0.4], align: -1 / 1 })`), duration on a left hours scale in a new token `--metric-sleep: var(--chart-4)`, score on a right 0-100 scale with per-bar fill from `sleepTone` (bars builder `disp.fill` per value), and the 7-day average duration line in `--muted`.
All charts keep one uPlot instance and update through `zoomTo`, so range changes animate (D11's keep-content rule applies here too). Tests: metrics unit tests for the per-metric config (bands, average); page tests for headlines, card order, empty state, loading; chart tests asserting series colors and the score color per value.

### D15. Resting HR SD in the recovery summary
`RecoveryOut` gains `rhr_sd_60d: float | None` from the value `window_stats` already returns; `Recovery` in `lib/api.ts` gains the field. Backend API test extends the Full summary scenario.

## Risks / Trade-offs

- [Disabling scroll anchoring on the week list could affect other insertions above the viewport, such as event ribbons loading] → `keepInPlace` already compensates manually for week switches; ribbons load into reserved space. Verify manually while scrolling up.
- [Keeping old content during reload can show stale numbers briefly] → `aria-busy` is set and the range control already shows the new choice; responses older than the newest request are dropped.
- [Paired bars on two scales can be misread] → distinct colors, both scales labelled with units, hover shows both values.
- [Vertical axis labels on 52 weeks are dense] → every other label from 27 bars on.

## Migration Plan

Frontend and an additive backend field only; deploy as usual, no data migration. Rollback is a plain revert.
