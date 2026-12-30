# Tasks

## 1. ARM64 container

- [x] 1.1 Remove the amd64 platform from `compose.yaml` and change `test_deployment.py` accordingly (still loopback only); verify the test passes
- [x] 1.2 Build and start the image on the Mac with a throwaway volume and no credentials; verify `/api/health` answers 200, the image is arm64, and data survives a rebuild

## 2. No push from development

- [x] 2.1 Refuse a push outside production mode in the shared push path; verify with API and MCP tests named after the scenarios, including that no request is sent and that sync still runs in development
- [x] 2.2 Show the refusal in the Planner as a readable message; verify with a page test

## 3. Off-site backup

- [x] 3.1 Add the `backup` Compose service, `.env.backup.example` (tracked, so add an exception in `.gitignore`) and `scripts/backup-offsite.sh`; verify with file-level tests that the service is in a profile, mounts the volume read-only and that the app does not read `.env.backup`
- [x] 3.2 Try it on the Mac against a local restic repository: a backup while the service runs, a second one that stores little, a forced failure that exits non-zero and removes nothing, and a restore into an empty volume with `PRAGMA integrity_check` = ok
- [x] 3.3 Document setup, cron line, checking and restore in the README; verify every command was run in 3.2 as written

## 4. Branches and installation guide

- [x] 4.1 Describe the `dev` and `main` branches and the release steps in `CLAUDE.md` and the README; verify no other rule contradicts them
- [x] 4.2 Replace the Ubuntu deployment section with the Pi guide: port check, clone, `.env` with `TZ` and keys, full Garmin history into intervals.icu before the first start, first start, watching the backfill in Settings, update and rollback; verify `grep -rniE "ubuntu|amd64|x86"` finds nothing outside the archive
- [x] 4.3 Add the rest of the Garmin export (older VO2 max, resting heart rate, HRV) to `openspec/ROADMAP.md`; verify it names what the export holds

## 5. Final check

- [x] 5.1 Run all quality gates from `CLAUDE.md` after the last edit; verify they pass

## Workflow follow-up

- User, before the first start on the Pi: the Garmin import into intervals.icu is done; check it for duplicates since 2026-07-05 and for old sleep, HRV and resting heart rate.
- User: create the R2 bucket and token, install on the Pi by the guide, run the first backup and one restore test there.
- User: delete test workouts pushed from the Mac in intervals.icu.
