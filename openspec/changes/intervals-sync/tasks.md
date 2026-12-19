# Tasks

## 1. Configuration and fixtures (spec: intervals-sync)

- [x] 1.1 Add `intervals_athlete_id`, `intervals_api_key` (`SecretStr`) and `intervals_poll_minutes` (default 15) to settings with a `sync_configured` property, document them in `.env.example`, and move `httpx` to runtime dependencies (design D2). Verify with pytest: defaults leave sync unconfigured, both credentials make it configured, and `repr(settings)` contains no part of the key
- [x] 1.2 Write `backend/scripts/record_intervals_fixtures.py` (design D10): reads the credentials from settings, fetches a short activity window, streams of one outdoor GPS activity with power and one indoor activity, and a few wellness days, anonymizes (names, coordinates shifted to a fake origin, streams truncated to 120 samples) and writes JSON to `backend/tests/fixtures/intervals/`. Document how to run it in README. Verify with a pytest of the pure anonymize function (no network): coordinates moved, names replaced, streams truncated, IDs kept
- [x] 1.3 Manual (user): run the recorder with real credentials and review the fixture files for personal data before they are committed. Verify the fixture files exist and contain no real names or coordinates near home

## 2. Training data store (spec: training-data)

- [ ] 2.1 Add the migration and ORM models for `activity`, `activity_stream`, `wellness_daily` and `sync_state` (design D3), with the FK from `activity` to `sport_mapping` and cascade from `activity_stream` to `activity`. Verify with pytest: a fresh DB is at the new head, and deleting an activity removes its stream row
- [ ] 2.2 Implement the stream codec (design D4: float64 for lat/lng, float32 otherwise, zlib) as pure functions. Verify with unit tests: round trip within float precision, empty channels, lat/lng keep sub-metre precision
- [ ] 2.3 Implement the pure normalizers `activity_from_payload`, `streams_from_payload` and `wellness_from_payload` against the recorded fixtures (SI units, UTC start plus offset, only present channels, `latlng` split into lat and lng). Verify with unit tests named after the training-data scenarios: Activity stored with summary values, Ride with power, Indoor workout without GPS, Wellness day stored
- [ ] 2.4 Implement upserts that store raw first (payload JSON in `raw_json`, original file under `raw/fit/`, gzip detected and decompressed, streams under `raw/streams/`; design D5) and then the normalized rows, resolving the sport through `resolve_sport` and reading it back through the mapping join. Verify with pytest: Activity imported twice, Wellness day updated later, Original file kept, Unknown type on import, Mapping change applies to stored activities
- [ ] 2.5 Implement `rebuild_normalized` from the raw data and local deletion of an activity with its stream row and raw files. Verify with pytest: Rebuild from raw (rebuilt rows equal imported rows), and a deleted activity leaves no raw files behind

## 3. intervals.icu adapter (spec: intervals-sync)

- [ ] 3.1 Implement `IntervalsClient` in `app/integrations/intervals.py` (design D1, D8): Basic auth, typed methods for activity list, original file, streams and wellness, injectable transport and clock, minimum 1 s gap between requests. Verify with contract tests in `backend/tests/contract/` over `httpx.MockTransport` serving the recorded fixtures: payloads parse into the models and the auth header is sent
- [ ] 3.2 Add error classification: 429/5xx -> retryable with `Retry-After` or exponential backoff from 30 s capped at 15 min, 401/403 -> auth error, 404 on file/streams -> no recording. Errors are logged with method, path and status only. Verify with contract tests: Rate limited (waits per fake clock, then succeeds), Invalid credentials raises the auth error, and Failed request is logged without the key (captured logs contain neither the key nor the authorization header)

## 4. Sync service (spec: intervals-sync)

- [ ] 4.1 Implement the initial sync (design D6.1): last 90 days of activities and wellness, details newest first, then `initial_completed_at`. Verify with pytest over the mock transport and a fake clock: First sync imports the last 90 days, Initial sync completion is recorded
- [ ] 4.2 Implement history listing in yearly windows back to 2000-01-01 and the detail backfill of `pending` activities by descending start time, with per-activity attempts and the `failed` / `none` states (design D6.2, D6.3, D8). Verify with pytest: Backfill proceeds newest to oldest, Backfill resumes after restart (a new service instance skips `done` rows), Backfill completes, One activity fails
- [ ] 4.3 Implement the poll (design D6.4): activities for 30 days and wellness for 7 days, replace changed payloads, delete activities missing from the window, fetch details of new ones. Verify with pytest: New activity appears after a poll, Activity edited at the source, Activity deleted at the source
- [ ] 4.4 Handle auth failure as a full stop: set `auth_failed` and the last error, change no data. Implement the status read model (configured, running, initial, backfill progress with oldest date and pending count, last success, last error, counts). Verify with pytest: Invalid credentials (no rows changed, status shows the auth error), Status during backfill

## 5. Background worker and sync API (spec: intervals-sync)

- [ ] 5.1 Implement the worker thread (design D7): started in the lifespan only when sync is configured, stopped on shutdown, poll interval from settings, a trigger event, and no parallel runs. Verify with pytest using a fake clock and the mock transport: Credentials configured (the first sync starts without user action), Credentials missing (no worker, no requests, the app serves normally)
- [ ] 5.2 Add `GET /api/sync/status` and `POST /api/sync` (202 `started` or `already_running`, 409 when not configured) in `app/api/sync.py`. Verify with API tests: Status does not reveal the key, Manual trigger, Trigger while a sync is running, and 409 without credentials

## 6. Settings screen (spec: intervals-sync)

- [ ] 6.1 Add `getSyncStatus` and `triggerSync` with response types to `src/lib/api.ts`, plus a pure helper that turns a status into display lines (not configured with the setting names, running, initial and backfill progress, last success, last error). Verify with vitest: Not configured names `TB_INTERVALS_ATHLETE_ID` and `TB_INTERVALS_API_KEY`, the backfill line shows the oldest date and pending count, and the helper output never includes key material
- [ ] 6.2 Replace the Settings placeholder with the sync status view (design D9): status lines, one "Sync now" button, refresh every 5 s while open, tokens-only styling. Verify with vitest that pressing the button calls `triggerSync` and refreshes the status (Sync now from Settings), and manually in the browser against the dev backend with and without credentials

## 7. Real data check

- [ ] 7.1 Manual (user + agent): set real credentials in `backend/.env`, start the dev stack, watch the initial sync finish in Settings and the backfill progress, and run the backup script while the backfill runs. Verify that activity and wellness counts match intervals.icu for the last 90 days and that `PRAGMA integrity_check` on the backup returns `ok`
- [ ] 7.2 Read the unmapped types from `GET /api/sport-mappings`, confirm the intervals.icu names for padel, disc golf and orienteering, and add a migration that inserts them as defaults and updates only `auto` rows (design D11). Verify with pytest that the new defaults resolve to the right sports and that a user override survives the migration
