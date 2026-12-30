# Proposal

## Why

The app is to run for real on a Raspberry Pi 5 that already hosts other containers. The Compose setup only builds for x86_64, there is no backup off the machine although the Pi runs from an SD card, and the Mac used for development shares one intervals.icu account with it. The real instance should also start with the athlete's whole history (since 2019), not only the months intervals.icu holds today.

## What Changes

- Build and run the container on 64-bit ARM. **BREAKING**: x86_64 is no longer the declared target.
- A nightly encrypted backup of the database and raw files to Cloudflare R2, keeping 14 daily and 12 monthly copies, with documented restore steps that are tried once.
- Pushing a week to intervals.icu works only in production mode, so test plans from the Mac cannot reach the real calendar. Reading from intervals.icu and Garmin stays on in development.
- Two long-lived branches: `dev` collects finished changes, `main` is what the Pi runs. Changes branch off `dev`.
- An installation guide for the Pi. The server starts with an empty database. The guide has the full Garmin history imported into intervals.icu before the first start, because the app lists old history only once.

Out of scope: access from outside and HTTPS (`remote-access`), copying the Mac's data, importing what intervals.icu does not take from the Garmin export (added to the roadmap).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `service-operations`: the image targets ARM64; adds the off-site backup.
- `plan-push`: pushing is refused outside production mode.

## Impact

- `compose.yaml`, `scripts/`, `.env.example`, a new `.env.backup.example`, `.gitignore`.
- `backend/app/api/plan.py`, the MCP `push_week` tool and their tests.
- `README.md`, `CLAUDE.md`, `openspec/ROADMAP.md`.
- New container image `restic/restic` on the Pi; a Cloudflare R2 bucket owned by the user.
