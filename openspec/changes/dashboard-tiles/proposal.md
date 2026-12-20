# Proposal

## Why

After `design-system` every control and color is shared, but the Dashboard layout is still one long column: three bare numbers, a stack of charts and a text list of weeks. It is hard to see at a glance whether form is moving the right way or how the training mix changed. The sport color tokens defined in `design-system` are not used anywhere yet.

## What Changes

- Fitness, Fatigue and Form are shown as tiles. Each tile shows today's value and its change against 7 days earlier. The Form tile also shows a form zone label (for example "Optimal" or "High risk").
- The fitness chart sits in a full-width card. HRV, resting heart rate and sleep each get a card with their latest value above the chart. On desktop the three wellness cards sit in one row; on a phone everything stacks.
- The weekly totals become a weekly view with sport colors: each of the 8 weeks shows a horizontal bar split into segments by sport family (share of the week's load), colored with that family's color, plus total time and load. The per-sport rows stay below each bar, each with a dot in its family color. A legend names the families present.
- No backend or API changes: all values come from the existing daily series, weeks and sports endpoints.

Out of scope: new metrics (ramp rate, monotony, targets), clickable tiles or drill-down pages, changing the chart range options, a light theme.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `dashboard`: Current form gains the 7-day change and the form zone; Wellness trends gains the latest value per measure; Weekly totals by sport gains the sport-colored load bar and legend; Dashboard on a phone covers the tile layout.

## Impact

- Frontend only: `src/routes/+page.svelte` (layout), a small form helper in `src/lib/` (delta and zone), tests in `src/routes/page.test.ts`.
- Uses the existing `--sport-<family>` tokens and the `Num`, `Message` and `Segmented` components.
- No new dependencies, no API, database or backend changes.
