# Proposal

## Why

The user checked the last polish round: it works, with four leftovers. The Stats threshold charts and Weekly volume do not zoom on a range change like the Dashboard and Health charts, the Stats presets differ from Health's, the Weekly table hides zones and wastes width, and the navigation icons are mixed up.

## What Changes

- Stats: threshold cards (FTP, eFTP, LTHR, threshold pace) and Weekly volume animate a range change as an x-axis zoom, like the Dashboard fitness chart and the Health charts. Weekly volume keeps its bar-height transition, tooltip and date labels.
- Stats range presets become 30 days (default), 90 days and 1 year, like Health; the weeks overlapping the range are loaded.
- Weekly table: always seven zone columns (Z1-Z7), a narrower Week column, and on the phone layout the Time value is the selected sport group's time.
- Navigation: the Dashboard's bars icon becomes the Stats icon; Dashboard gets a tiles icon.

## Capabilities

### New Capabilities

### Modified Capabilities
- `stats`: range presets, Weekly volume zoom, Weekly table zones and phone time, range-change animation.
- `app-shell`: distinct Dashboard and Stats icons.

## Impact

Frontend only: `lib/stats.ts`, `routes/stats/+page.svelte`, `ThresholdCards`, `WeeklyVolume`, `WeeklyTable`, `lib/ui/Icon.svelte`, and their tests. No API or dependency change.
