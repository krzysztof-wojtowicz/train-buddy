# Proposal

## Why

The previous polish round left some rough edges: the date range picker still escapes the screen, several Stats and Health charts still jump on a range change, a few Stats texts read poorly, and the activity detail still shifts when its map arrives. The Weekly volume bars, which grow to their new heights, set the standard every data change should follow.

## What Changes

- Shared date range picker: the popover stays inside the viewport (fixed at its real root cause), and the trigger has a fixed width so it does not resize with the label.
- App-wide principle: data changes animate in place (values and shapes tween to the new state, as the Weekly volume bars do); nothing swaps abruptly.
- Stats: every chart animates on a range change (threshold trend lines on both axes, sport split bar, weekly volume, weekly table); the Weekly table also animates when the group toggle changes; zone cells show h:mm:ss with a larger gap after Ascent; sport split values are grouped with their units ("67%", "30 km", "5 sessions") with clear gaps between the groups.
- Health: every chart (HRV, resting HR, sleep, steps, floors) animates on a range change, axes included, with no jump when the animation ends.
- Activity detail: when the activity has a GPS track, the whole detail stays in its skeleton until the map is ready, then everything appears at once; without a track it shows as soon as the detail is in; a map that fails to load never blocks the page.

## Capabilities

### New Capabilities

### Modified Capabilities
- `app-shell`: date range picker placement and fixed trigger width; new "Data changes animate in place" principle; activity detail loading scenarios in "Skeleton placeholders".
- `stats`: sport split grouping, zone cell format and spacing, smooth range change for every section, animated weekly table group change.
- `health`: smooth range change covers every chart and both axes.
- `activity-log`: the activity detail waits for its map before it is shown.

## Impact

Frontend only: `lib/ui/DateRangePicker.svelte`, `lib/chart-style.ts` (`zoomTo`), `WellnessChart`, `SleepChart`, `ThresholdCards`, `SportSplit`, `WeeklyTable`, `WeeklyVolume`, `lib/stats.ts`, `routes/stats`, `routes/health`, `routes/activities/[id]`, `lib/ActivityMap.svelte`, and their tests. No API or dependency change.
