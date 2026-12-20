# Design

## Context

See proposal.md (Why). The Dashboard (`src/routes/+page.svelte`) already loads everything this change needs. The daily series (`getLoadDaily`) gives CTL, ATL, TSB and wellness per day for the picked range, and the range is at least 42 days, so the entry 7 days back is normally present. `getLoadWeeks` gives 8 weeks with per-sport time and load, and `listSports` gives each sport's `family`. The families in the catalog are `run`, `ride`, `swim`, `gym`, `racket`, `target` and `other`, and `tokens.css` defines `--sport-<family>` for each (design-system D1). Shared components (`Num`, `Message`, `Segmented`) and the chart helpers already exist.

## Goals / Non-Goals

**Goals:**
- Two pure helpers with unit tests, and the layout and markup changes in one page.
- Accessible output: tiles are a `<dl>`, the color bar is decorative and the numbers stay in text.

**Non-Goals:**
- Making charts redraw on window resize. This change does not alter existing chart sizing behaviour.
- A new reusable `Card` or `Tile` component. The card style is used by this page only, so it stays as page CSS. If a second screen needs it later, it moves to `src/lib/ui/` then.

## Decisions

### D1. `src/lib/form.ts`: `weekChange` and `formZone`
- `weekChange(days, key)` returns `Math.round(today[key] - weekAgo[key])`, or `null` when there is no entry for the date 7 days before the last entry. The match is on the date string, not on the array index, so a gap in the series cannot shift it. Rounding the difference, not each value, gives the true week-on-week change: 48.6 and 45.2 give +3 (the spec scenario). The week-ago value is not shown on the tile, so no visible pair of numbers can disagree with it.
- `formZone(tsb)` returns the zone name and a token name: Transition `--warning`, Fresh `--accent`, Grey zone `--muted`, Optimal `--success`, High risk `--danger`. The thresholds follow the spec, and they match the absolute TSB zones intervals.icu shows, since the data comes from there.
- A change is formatted as `+3`, `-2` or `0` inside `Num`. The minus stays inside `.num` (design-system D2). The change uses `--muted` for every metric, because whether a rising value is good depends on the metric: rising fatigue is not good news, so green for "up" would mislead.
*Alternatives:* computing the change in the backend (an API change for a subtraction); coloring the changes (misleading, as above); zones as a percentage of CTL (newer intervals.icu option, but harder to explain and not what the stored values are based on).

### D2. Layout with CSS grid in the page
- Tiles: `<dl class="tiles">`, a 3-column grid at every width (each tile has a value about 3 characters wide, so 390 px fits). Each tile is a `div` holding `dt` (label), `dd` (value, `--text-xl`), then the change and, on Form, the zone name in the zone color.
- Below the tiles comes the range `Segmented`, then the fitness chart in a full-width card.
- Wellness: `.wellness` is one column, and `grid-template-columns: repeat(3, 1fr)` at `min-width: 768px` (the same breakpoint as the shell). Each card has a heading, the latest value (`Num`, `--text-lg`) and the chart, or "No data".
- Card style: `--surface` background, 1px `--border` and `--radius-lg`. The weeks list already uses this style.
*Alternatives:* a 2-column desktop layout with the fitness chart beside the tiles (charts get too narrow on 1024 px laptops).

### D3. Latest wellness value
For each measure, the page takes the last non-null value of its array in the current range. That way it follows the range for free, because the arrays are derived from `days`. HRV and resting HR are rounded to whole numbers. Sleep uses `formatDuration(sleep_s)`. A measure with no values shows only "No data", as today.

### D4. Weekly bar by family
- `familyLoads(week, sports)` lives in `form.ts`, next to the other dashboard helpers. It groups `week.sports` by family, sums the load per family, and returns the families in a fixed order: run, ride, swim, gym, racket, target, other. A sport key missing from the catalog counts as `other`.
- The bar is a flex row 8px high with `--radius-sm`. Each segment has `width: share%` and `background: var(--sport-<family>)`. Zero load gives an empty track. The bar is `aria-hidden="true"`, because the sport rows below it carry the same information as text.
- Each sport row gets an 8px dot in its family color before the name. This replaces the old per-sport `--chart-load` share bar.
- The legend is one line above the list: a dot and a name for each family that appears in the 8 weeks, in the same fixed order. Display names come from a small map in `form.ts` (`run: 'Run'`, `gym: 'Gym'`, …), because families have no name in the API.
*Alternatives:* segments per sport (two run sports would sit next to each other in the same color); a uPlot stacked chart (more code, and no hover is needed for 8 rows).

### D5. Tests
- `form.test.ts`: unit tests for `weekChange` (change, 0, missing entry), `formZone` (every boundary from the spec scenario) and `familyLoads` (grouping, order, unknown sport, zero load).
- `page.test.ts`: tiles with change and zone, latest wellness value, the latest value after a range change, the segment widths and colors of a week, and the legend families. The existing dashboard tests keep passing, and their selectors are updated where the markup moves.
- Phone viewport and Desktop wellness row are checked by eye in the browser, because happy-dom does not apply media queries.

## Risks / Trade-offs

- [Charts read their container width only when they are created] → On desktop the wellness charts are created inside the grid cards, so they get the card width. Resizing the window afterwards does not refit them, which is the same as today (see Non-Goals).
- [Absolute TSB zones fit poorly for very low or very high CTL] → Acceptable for one athlete. Switching to CTL-relative zones later only changes `formZone`.
- [Two families can look alike, for example ride coral and the coral primary color] → The family name is always in the legend and in the sport rows, so color is never the only cue.
