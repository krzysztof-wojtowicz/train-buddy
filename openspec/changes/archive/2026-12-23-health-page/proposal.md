# Proposal

## Why

Recovery data already flows in from intervals.icu every day, but the app shows only three numbers of it on the Dashboard's Recovery card. The athlete wants a calm, readable view of their health metrics over time, to see how sleep, HRV and resting heart rate respond to training and to daily activity.

## What Changes

- A new **Health** screen at `/health`, the last navigation destination, with a page-wide range (30 days by default, 90 days, 1 year, or a custom range).
- A row of metric tiles for the data the user's account actually delivers:
  - **HRV**: 7-day average with its Balanced/Low/High status.
  - **Resting HR**: 7-day average and the difference to normal.
  - **Sleep**: last night's duration with its score and quality.
  - **Steps** and **Floors**: the latest day and the 7-day average.

  Body battery, VO2max, SpO2 and stress are not delivered for this account, so they are left out.
- Selecting a tile shows that metric in a large chart of the range: daily values, a 7-day average line, and for HRV the normal band.
- The Dashboard's Recovery card opens Health.
- Backend endpoint `GET /wellness/series` with the daily values. Steps, floors and sleep quality are read from the stored raw wellness. No migration.
- Skeleton placeholders while loading (from `loading-skeletons`).

## Capabilities

### New Capabilities
- `health`: the wellness series API and the Health screen.

### Modified Capabilities
- `app-shell`: Health added to the navigation after Stats.
- `dashboard`: the Recovery card opens Health.

## Impact

- Backend: `api/wellness.py` gains the series route. It reuses `WellnessDay` and the existing `/wellness/recovery` summary for the tiles.
- Frontend: `routes/health/+page.svelte`, `lib/metrics.ts` extended into the metric list for Health, `WellnessChart.svelte` (height and an optional average line and band), a nav link and a `health` icon. It reuses `Card`, `Segmented`, `DateRangePicker`, `Num` and the existing Recovery color rules.
- Depends on `loading-skeletons` and `stats-page` (navigation order).
