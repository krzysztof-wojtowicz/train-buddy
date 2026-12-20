# Proposal

## Why

train-buddy has a working skeleton but no training data: every screen is a placeholder. intervals.icu is the single integration layer (Garmin -> Garmin Connect -> intervals.icu), so importing activities, their recordings and daily wellness from it is the prerequisite for every later feature (activity log, training load, planner, MCP).

## What Changes

- Add an isolated intervals.icu adapter that authenticates with the athlete ID and API key read from local configuration (`.env`). The key is never stored in the database, returned by the API, shown in the UI or written to logs.
- Initial sync: import the last 90 days of activities (with their original files and streams) and wellness first, so the app is usable within minutes.
- Background backfill: then import the entire remaining history, newest to oldest, resumable across restarts and rate-limited.
- Ongoing sync: an in-process scheduler polls intervals.icu every 15 minutes (configurable) for new or changed activities and wellness. No webhooks, because the server is not publicly reachable. A manual "Sync now" trigger is also available.
- Store activities, per-activity streams (one row per activity, each channel a compressed array) and daily wellness as normalized data. Store verbatim API payloads and original activity files as raw data, so normalized data can be rebuilt.
- Resolve each activity's sport through the existing sport mapping. Confirm the intervals.icu type names for padel, disc golf and orienteering against real data and add default mappings for them.
- Replace the Settings placeholder with a sync status screen: connection state, initial sync and backfill progress, last successful sync, last error, counts, and a "Sync now" button.

## Capabilities

### New Capabilities
- `intervals-sync`: connecting to intervals.icu and keeping local data in step with it: credentials, initial sync, backfill, polling, change and deletion handling, rate limits and errors, sync status and manual trigger (API and Settings screen).
- `training-data`: the source-independent store of activities, activity streams and daily wellness that all later features read.

### Modified Capabilities
- None. The extra default sport mappings for padel, disc golf and orienteering are seed data within the existing `sport-catalog` behavior.

## Impact

- Backend: new `app/integrations/intervals.py` (adapter), `app/domain/` sync logic, `app/sync/` worker, `app/api/sync.py`; new Alembic migrations for `activity`, `activity_stream`, `wellness_daily`, `sync_state` and the extra sport mappings.
- Configuration: new `TB_INTERVALS_ATHLETE_ID`, `TB_INTERVALS_API_KEY`, `TB_INTERVALS_POLL_MINUTES` settings, documented in `.env.example`. Sync is disabled when the credentials are missing.
- Dependencies: `httpx` moves from dev to runtime dependencies.
- Frontend: Settings route and the typed API client in `src/lib/api.ts`.
- Data directory: new raw kinds under `raw/` (original activity files, streams payloads). Disk use grows with history (estimated a few GB for years of 1 Hz data).
- Tests: contract tests against recorded, anonymized intervals.icu fixtures under `backend/tests/fixtures/intervals/`. No test touches the network.
