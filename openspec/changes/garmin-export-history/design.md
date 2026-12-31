# Design

## Context

- `upsert_wellness` writes every column of a day from the payload, also empty ones, and `refresh_wellness` does so for the whole history once a day. Anything written straight into `wellness_daily` for an old day is gone within 24 hours.
- Steps and floors have no column; `/api/wellness/series` reads them from `raw_json`.
- The API payload has `tempRestingHR` and `tempWeight` (recorded in `backend/tests/fixtures/intervals/wellness.json`); `wellness_from_payload` ignores them.
- `garmin_day` is replaced per day by the Garmin read, which goes back 7 days before the last success, 365 at most.

Field meanings, checked on the user's file:

| Value | File in the ZIP | Field |
|---|---|---|
| Resting heart rate | `UDSFile_*` | `currentDayRestingHeartRate` |
| Steps, floors | `UDSFile_*` | `totalSteps`; `floorsAscendedInMeters` / 3.048, rounded |
| Sleep score | `*_sleepData` | `sleepScores.overallScore` |
| HRV and range | `*_healthStatusData` | metric `HRV`: `value`, `baselineLowerLimit`, `baselineUpperLimit` |
| VO2 max per day | `MetricsMaxMetData_*` | `vo2MaxValue` by `maxMetCategory` (`GENERIC`, `CYCLING`), newest `updateTimestamp` |
| VO2 max per activity | `ActivityVo2Max_*` | `vo2MaxValue` by `sport` (`RUNNING`, `CYCLING`), newest `timestampGmt` |

- `restingHeartRate` is a rolling value: on 2026-12-19, the one day both have, it is 64 while `currentDayRestingHeartRate` and intervals.icu say 56.
- The mean of seven `HRV` values is within 1 ms of Garmin's weekly average on 280 of 350 days, so it is the overnight average.

## Goals / Non-Goals

**Goals:** one place where the precedence is decided; the import can be repeated; no reader has to know about the export.

**Non-Goals:** a general importer for other files or vendors, an upload in the app, storing the ZIP.

## Decisions

**D1. A table `garmin_export_day` beside `wellness_daily`, merged on write.** It holds `date`, `resting_hr`, `hrv`, `sleep_score`, `steps`, `floors`. One function sets a wellness row from its payload and then fills its empty columns from this table; `upsert_wellness`, `rebuild_normalized` and the import all use it. Alternatives: merging when reading touches every reader (recovery, series, readiness, notification, MCP); skipping empty values in `upsert_wellness` would keep values that were deleted at the source.

**D2. `steps` and `floors` become columns of `wellness_daily`.** They need the same filling as the others, and the series API then reads columns only. Sleep quality stays in the payload.

**D3. Days without a wellness record get one**, with the payload `{"id": "<date>"}`, so a rebuild works on it like on any other.

**D4. VO2 max and HRV range go straight into `garmin_day`**, into missing days and empty columns only. A later API read replaces a day as a whole, which is the wanted precedence, and it does not reach older days. `raw_json` of an added day is `{"source": "export"}`.

**D5. Temporary values are dropped in `wellness_from_payload`.** Migration `0027` adds the table and columns and applies the same rules to stored rows with SQL (`json_extract`), so placeholders disappear at the first start and not at the next refresh.

**D6. A command, not an upload.** `python -m app.garmin_export <zip>`, run with `docker compose run --rm -v <zip>:/import.zip:ro train-buddy ...`. Cloudflare refuses request bodies over 100 MB on the Free plan and the file has 190 MB; it is needed once. The service may keep running: the ZIP is parsed first, then everything is written in one short transaction, which waits for other writers like any other.

**D7. The ZIP is data from outside.** Only members matching the names above are read, in memory, nothing is extracted. A size limit per member (50 MB; the largest needed one is below 1 MB) guards against a broken file. The output names files only by their kind (`UDSFile`, `sleepData`, ...), because full names hold the account number, and never shows a value.

## Risks / Trade-offs

- [Garmin changes the export's format] → the command fails or reports 0 days for a kind; nothing is overwritten.
- [Imported VO2 max is a whole number, the API gives decimals] → the seam is about a year back, outside the 14-day trend.
- [One placeholder day, 2022-06-07, is not marked as temporary] → it stays 65; not worth a special case.
- [A temporary value could be one the user typed as a default] → it is still not a measurement of that day.
- [The first Garmin read on an empty database after an import replaces imported days] → only with values of the same source.

## Migration Plan

1. Back up, update the Pi as in the README. Migration `0027` runs at the start.
2. Copy the ZIP to the Pi, run the command, compare its counts with the table in the proposal, delete the ZIP.
3. Rollback: check out the previous commit and restore the backup, as for every schema change.
