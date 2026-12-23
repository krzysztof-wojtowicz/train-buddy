# Proposal

## Why

A round of hands-on use found layout bugs at in-between widths, jumps and flashes during loading, and a few screens whose presentation reads poorly (Stats sections, Health as tiles plus one chart). This change fixes the bugs and polishes those screens before more features land on top of them.

## What Changes

Bugs (no spec change, fixed with regression tests; see design.md):
- Planner: the list jumps when "Load earlier weeks" is pressed (breaks the existing "Loading weeks" requirement).
- Dashboard: month calendar dots are gray after a reload until the month changes (sport colors resolved before the sports load).
- Planner: day and activity tiles overflow at widths just above the phone breakpoint.
- Activity detail: the map placeholder sits below the summary while the map renders beside it, so content shifts.
- Settings: texts break at widths just above the phone breakpoint.
- Stats: too little space between the header and the threshold cards.

Behaviour changes (spec deltas):
- Activity detail laps card: the Plan view no longer shows the "Planned / Done" totals line.
- Settings: zone chips are shown in their zone colors.
- Dashboard: the Settings gear becomes a bordered square icon button in the shared button style, vertically centered with the title.
- Activities: while new filter results load, the current list stays visible and is then swapped (no flash).
- Shared date range picker: its popover always stays inside the viewport.
- Stats: a range change keeps the shown content until the new data arrives and animates charts; weekly volume dates move onto the x axis and the hover summary is vertically centered; the sport split gets a clear type hierarchy; weekly table headers align with their columns.
- Health: a range change keeps content and animates charts; the tiles and single selectable chart are replaced by five metric cards, each with its headline value and its own chart (HRV and resting HR with 7-day average and baseline band in the heart-rate color, sleep duration and score as paired bars with an average line, steps and floors as bars with an average line). **BREAKING** (UI only): tile selection goes away.
- Recovery summary API: also returns the resting HR 60-day standard deviation, for the resting HR baseline band.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: shared date range picker popover kept inside the viewport.
- `dashboard`: Settings button styled as a bordered square icon button centered with the title.
- `activity-log`: filter changes keep the current list until new results arrive.
- `activity-analysis`: Plan view without the totals line.
- `settings`: zone chips in zone colors.
- `stats`: range change keeps content and animates; weekly volume axis dates and centered hover summary; sport split hierarchy; weekly table header alignment.
- `health`: five per-metric chart cards replace tiles and the selectable chart; range change keeps content and animates.
- `training-data`: recovery summary adds the resting HR 60-day standard deviation.

## Impact

- Frontend: `routes/planner/+page.svelte`, `lib/WeekRow.svelte`, `lib/ui/WeekActivityTile.svelte`, `lib/MonthCalendar.svelte`, `routes/+page.svelte`, `routes/activities/+page.svelte`, `routes/activities/[id]/+page.svelte`, `lib/LapsTable.svelte`, `routes/settings/+page.svelte`, `lib/ui/DateRangePicker.svelte`, `routes/stats/+page.svelte`, `lib/WeeklyVolume.svelte`, `lib/SportSplit.svelte`, `lib/WeeklyTable.svelte`, `lib/ThresholdCards.svelte`, `routes/health/+page.svelte`, `lib/WellnessChart.svelte`, `lib/metrics.ts`, `lib/tokens.css` (sleep color token).
- Backend: `app/api/wellness.py` recovery response gains `rhr_sd_60d` (additive, no migration).
- No new dependencies.
