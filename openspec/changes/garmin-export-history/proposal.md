# Proposal

## Why

intervals.icu took over only the activities and sleep from Garmin's data export. Before 2026-12-19 it has no steps, floors, sleep score or HRV, and its resting heart rate is a fixed placeholder (58, later 65) that the app stores as a measurement. The user has the export file, which holds the measured values back to 2019.

## What Changes

- Resting heart rate and weight that intervals.icu marks as temporary are no longer stored as measurements. Days already stored are corrected.
- A command run on the server imports a Garmin data export (ZIP): resting heart rate, overnight HRV, sleep score, steps and floors per day, VO2 max for running and cycling, and the balanced HRV range.
- It fills only values that are missing. Values from intervals.icu and Garmin's API always win, also when they arrive later.
- Imported values survive the daily wellness refresh, which today replaces each day as a whole.
- Sleep duration is not imported: intervals.icu has every night of the export.
- Nothing is sent to intervals.icu or Garmin.

Found on 2026-12-30 by comparing the user's export with intervals.icu:

| Value | In the export | Real values in intervals.icu |
|---|---|---|
| Resting heart rate | 2391 days since 2019-10-03 | since 2026-12-19 |
| Steps | 2368 days since 2019-10-03 | since 2026-12-19 |
| Floors | 1619 days since 2022-06-06 | since 2026-12-19 |
| Sleep score | 1472 nights since 2022-06-07 | since 2026-12-20 |
| Overnight HRV | 427 nights since 2025-09-17 | since 2026-12-20 |
| Running VO2 max | 879 days since 2019-10-04 | 2026-12-30 only |
| Balanced HRV range | 423 days since 2025-09 | none; the app reads 365 days from Garmin |

Out of scope: a chart of VO2 max over time (`vo2max-history` on the roadmap). The app shows the current VO2 max with its 14-day change and the current HRV range, so their older values are stored but not visible yet. Also out of scope: an upload in the app, the other files of the export (stress, Body Battery, training readiness, race predictions) and overnight HRV before 2025-09-17, which the files examined do not hold.

## Capabilities

### New Capabilities
- `garmin-export`: importing daily health history from a Garmin data export file and how it combines with the synced sources.

### Modified Capabilities
- `training-data`: temporary resting heart rate and weight of the source are not measurements.
- `intervals-sync`: the daily wellness history refresh keeps imported values where the source has none.

## Impact

- Backend: wellness mapping and storage, a new import module with a command, migration `0027`, the wellness series API (same answer, steps and floors from columns).
- Charts, the 60-day resting heart rate baseline and Claude's health data lose the placeholder values and gain the history. No frontend change, no new dependency.
- README: how to run the import. The user copies the ZIP (190 MB) to the Raspberry Pi once and deletes it afterwards.
