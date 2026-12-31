# Tasks

## 1. Temporary values and storage

- [x] 1.1 Drop resting heart rate and weight marked as temporary in `wellness_from_payload` and map steps and floors (design D2, D5); verify with unit tests for the scenarios "Temporary resting heart rate", "Temporary weight" and "Measured value"
- [x] 1.2 Migration `0027`: table `garmin_export_day`, columns `steps` and `floors`, correction of stored rows (design D1, D2, D5); verify with a migration test for "Stored placeholder corrected" and a downgrade
- [x] 1.3 Read steps and floors from the columns in `/api/wellness/series`; verify that the existing series tests pass unchanged
- [x] 1.4 Fill empty wellness columns from `garmin_export_day` in one function used by `upsert_wellness` and `rebuild_normalized` (design D1); verify with tests for "Source catches up", "Daily refresh", "Imported value kept" and "Rebuild"

## 2. Import command

- [x] 2.1 Parse the export into values per day (design: field table, D7) from a small made-up ZIP built in the test, with no real data; verify with tests for "Resting heart rate of the day", "Zero is not a value", "Several estimates on a day", "Only an activity estimate", "Wrong file" and "Damaged part"
- [x] 2.2 Store the parsed days in one transaction (design D1, D3, D4) and return the counts; verify with tests for "Day imported", "Day unknown so far", "Sleep duration left alone", "Synced value kept", "Placeholder replaced", "Garmin range kept" and "Second run"
- [x] 2.3 Command `python -m app.garmin_export <zip>` with the summary and exit codes; verify with a test for "Summary" and that a failure prints no health value or account identifier
- [x] 2.4 README: how to request the export, run the import and delete the file; add `garmin_export_day` to `backend/app/db/README.md`; verify by running the documented command as written

## 3. Integration check

- [x] 3.1 Build the production image, run the command with the user's export against a throwaway volume, and compare the counts with the proposal's table; remove the container, volume and image afterwards
- [x] 3.2 Run all quality gates of `CLAUDE.md` after the last edit; verify that all pass

## Workflow follow-up

- Archive the change after the user has tried it.
- After the release the user runs the import on the Raspberry Pi and deletes the ZIP there.
