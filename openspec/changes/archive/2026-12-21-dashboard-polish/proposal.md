# Proposal

## Why

The Dashboard has all its data, but it reads poorly. The three form tiles take a whole row, their changes are all grey, so good and bad weeks look the same, and the range toggle touches the chart card. The charts show times on a date axis and dark, small hover dots. Changing the range just swaps the screen. The weekly list shows 8 weeks when one week at a time is enough. The wellness charts are also sparse: HRV, sleep and resting HR synced from Garmin into intervals.icu after our first import never reach the app, because the service re-reads only the last 7 days of wellness.

## What Changes

- Form tiles get smaller and sit in a column beside the fitness chart from 768 px. Below that they sit in one row above the chart. Each value is larger, with its change to the right labelled "vs 7d" and colored by what it means for that metric (success, danger, warning or muted tokens). Tiles, cards and charts refit when the window gets narrower as well as wider.
- The range toggle moves into the page header, so it is spaced from the cards and clearly applies to every chart on the page.
- The shared segmented toggle gets a sliding marker that stretches while it moves. This applies on every screen that uses it.
- Range changes zoom the charts out or in from the old date range to the new one (under 400 ms). There is no motion when the user prefers reduced motion.
- Every chart gets slightly thicker lines, a cursor line and dots that glide instead of jumping, and a compact legend whose entries keep fixed positions.
- All date-axis charts show dates without times, on the axis and on hover. Hover dots are larger and filled with their line's color. Today they render dark because of a bug.
- Wellness cards become one reusable metric card driven by a list of metric definitions. Adding a measure later is one entry in that list.
- **BREAKING (UI)**: The weekly list of 8 weeks is replaced by one week card. It defaults to the last complete week and has a custom week picker (arrows and a list of recent weeks): a fixed-width week button so the arrows never move, and a list that always opens inside the viewport. The separate family legend is removed, because each sport row already carries its family color.
- Once a day, after the backfill is done, sync re-reads the wellness of the whole imported history. Days that changed at the source, including ones uploaded late from Garmin, are replaced.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `dashboard`: tile layout and change colors, header range toggle, range-change animation, date-only chart dates, a single selectable week instead of 8 weeks, no family legend, phone layout of the tiles.
- `app-shell`: the shared segmented toggle gets an animated marker. The chart style gets filled, series-colored hover dots and date-only date axes.
- `intervals-sync`: a daily full-history wellness refresh after the backfill.

## Impact

- Frontend: `src/routes/+page.svelte`, `src/lib/form.ts`, `src/lib/chart-style.ts`, `src/lib/FitnessChart.svelte`, `src/lib/WellnessChart.svelte`, `src/lib/ui/Segmented.svelte`, new `src/lib/MetricCard.svelte` and `src/lib/ui/WeekPicker.svelte`, and their tests.
- Backend: `app/sync/service.py`, a new `SyncState` column with an Alembic migration, and sync tests with recorded fixtures.
- API: no endpoint changes. `GET /api/load/weeks?until=…&count=1` already serves one week.
- Load on intervals.icu: about one extra wellness request per imported year, once a day.
