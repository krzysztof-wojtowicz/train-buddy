# Proposal

## Why

The app stores running VO2 max back to October 2019 once the Garmin export is imported, but shows only the current value with its 14-day change. The history cannot be seen anywhere.

## What Changes

- Health gets a "VO2 max history" card below the Performance card: one chart with a line for running and one for cycling.
- The card has its own range, "Last month", "1 year" or "All" (default), independent of the page range, which ends at 366 days and so cannot show the whole history.
- The readings of a sport are joined by a line across days without one. A break of more than 90 days, the age at which the app stops showing a value as current, leaves a gap.
- A new endpoint returns all readings, Garmin before intervals.icu for each day.

Found on 2026-12-31 in the user's export:

| | Running | Cycling |
|---|---|---|
| Days with a reading | 879 since 2019-10-04 | 12 since 2025-09-03 |
| Longest break | 69 days | 340 days |
| Breaks over 90 days | none | 1 |

Decided from it: the watch change of June 2022 is not marked, because the readings go on across it without a jump.

Out of scope: rating colors behind the lines (the limits change with age), smoothing or averaging, race times over time, and the history for Claude through MCP, which keeps the newest value.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `health`: an endpoint for all VO2 max readings and a card that charts them.

## Impact

- Backend: one endpoint in `backend/app/api/performance.py`. No migration.
- Frontend: a new card on Health, one API function, a two-year step for the shared date axis. No new dependency.
- Useful in full only after the Garmin export is imported on the Raspberry Pi; before that the chart shows what Garmin's API gave, up to a year.
