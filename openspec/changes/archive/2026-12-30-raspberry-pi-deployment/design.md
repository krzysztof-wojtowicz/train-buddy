# Design

## Context

Checked on 2026-12-30:

- The Pi: aarch64, 4 GB RAM (2.7 GB available), SD card with 104 GB free, Compose v5.6.0, `homeassistant` and `shairport-sync` running. `docker ps` lists no ports for them, probably host networking, so whether 8420 is free is still to be checked.
- The Mac's Docker is linux/arm64 too, so the image can be tried there.
- Local data: 112 activities take 30 MB of raw files and a 12 MB database.
- The app on the Mac has activities from 2026-07-05 only. The user has since imported the Garmin export into intervals.icu and sees activities back to 2019 there; duplicates and wellness are not checked yet. The app already imports everything intervals.icu has: 90 days first, then yearly windows back to 2000 (`SyncService.list_history`).
- `history_complete` is set once. Afterwards a poll reads the last 30 days, so older activities added to intervals.icu later are never listed.
- The Garmin export lists 1814 activities from 2019 to 2026. Its sleep and daily summaries go back to 2019, VO2 max to 2022.
- Two databases would both create events in one intervals.icu calendar.

## Goals / Non-Goals

**Goals:** one command to update the Pi, a backup that survives the SD card, a full history from the first start.

**Non-Goals:** automatic deployment, images built in CI, monitoring.

## Decisions

**Native build on the Pi.** Remove `platform`/`platforms` from `compose.yaml`; the Pi and the Mac both build arm64. Alternative: CI pushing to a registry, which is more to maintain for one server.

**restic to R2.** It encrypts on the Pi, stores unchanged files once, and handles retention. Full copies would not fit: 1814 activities at today's 0.27 MB each are about 0.5 GB of raw files, so 26 copies would pass R2's free 10 GB. With restic only the database adds up. Alternative: `rclone` with dated archives, rejected for that reason.

**A host script plus a Compose service.** `scripts/backup-offsite.sh` makes the database copy with Python's `sqlite3` inside the app container (`VACUUM INTO` a file in the volume), then runs the `backup` service: `restic/restic` at a pinned version, in a Compose profile so `up` does not start it, with the volume mounted read-only. Cron starts the script nightly. `scripts/restore-offsite.sh` does the reverse, so a restore is one command under stress. Nothing but Docker is needed on the host. `restic forget --prune` runs only after a successful backup.

**Backup keys in `.env.backup`.** Only the backup service reads it, so the app never sees the R2 keys. The R2 token is limited to one bucket. The restic password must also be stored off the Pi: without it the backup is unreadable.

**`TB_ENV` decides about pushing.** Compose already sets `TB_ENV: prod` and the default is `dev`, so the safe case needs no setup. The check sits in the shared `push()` path of the API and MCP. Alternative: a separate switch, which could be forgotten.

**History through intervals.icu, not our own importer.** intervals.icu takes Garmin's full export by the download link from Garmin's e-mail, with activity names. The app then reads it like any other data. The order is: import into intervals.icu, check the oldest activities there, then start the app on the Pi. At one request a second and two requests per activity, the details take at least an hour.

**Branches.** `change/<name>` → `dev` → `main`. The Pi tracks `main`. A release is a fast-forward of `main` to `dev`, a push by the user, and `git pull && docker compose up -d --build` on the Pi, after a backup.

## Risks / Trade-offs

- [A failing nightly backup goes unnoticed] → the script exits with an error and logs; the README tells how to check the latest copy. An alert can follow later.
- [Garmin's download link has expired] → request a new export; it can take days, so the user starts with this.
- [The import duplicates the activities since 2026-07-05] → forum posts disagree; compare a few recent weeks in intervals.icu before the first start.
- [Garmin's export may bring no HRV or resting heart rate into intervals.icu] → a forum user got one more year with the wellness download for the past year. The rest stays on the roadmap.
- [History imported after the first start is not seen] → documented; the remedy is a new empty volume while there is no user data.
- [Events pushed from the Mac stay in the calendar] → the user deletes them by hand in intervals.icu.
- [SD card wear] → accepted; the backup covers it.

## Migration Plan

New installation, no data moves. Rollback: check out the previous commit of `main`, rebuild, and restore the backup taken before the update if the database was migrated.

## Local test

2026-12-30, on the Mac with Compose v5.6.0 (the Pi's version), throwaway volumes and a local restic repository:

- The image is arm64 and answers `/api/health` with 200; data survives recreating the container.
- Two backups: the first stored 4.8 MB, the second 955 bytes. 60 of 60 health requests during them answered 200.
- 37 copies spread over 20 days and 15 months became 25: 14 daily ones and 11 older monthly ones, the 12th month being covered by a daily one.
- A wrong password and a stopped app both make the script exit with an error; no copy was removed.
- Restore into an empty volume and over newer data: `integrity_check: ok`, stored text and the checksum of a raw file match.

Not tested: R2 itself, cron, and anything on the Pi.
