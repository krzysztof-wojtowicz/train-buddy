# Design

## Context

See proposal.md (Why) and the specs `intervals-sync` and `training-data`. Current state after `bootstrap-foundation`:

- FastAPI app factory with a lifespan that runs Alembic migrations (`app/main.py`, `app/db/migrate.py`). Sync SQLAlchemy 2 sessions on a SQLite engine with WAL and foreign keys (`app/db/engine.py`).
- `app/db/raw.py: store_raw(data_dir, kind, day, item_id, ext, content)` writes `raw/<kind>/YYYY/MM/<id>.<ext>` atomically.
- `app/domain/sports.py`: `sport` and `sport_mapping` ORM models, `resolve_sport(session, source, external_type)` (records unknown types as `auto` rows with `other`), `set_mapping`. The source key used so far is `intervals_icu`.
- Settings via pydantic-settings with the `TB_` prefix (`app/core/config.py`). Tests block sockets (`pytest-socket`).
- Frontend: SvelteKit SPA, typed client in `src/lib/api.ts`, Settings route is a placeholder.

intervals.icu API facts the design relies on (to be confirmed by the recorded fixtures, task 1):
- Base URL `https://intervals.icu/api/v1`, HTTP Basic auth with username `API_KEY` and the key as password.
- `GET /athlete/{id}/activities?oldest=&newest=` returns full activity summaries (id like `i123456`, `type`, `name`, `start_date` UTC, `start_date_local`, `distance`, `moving_time`, `elapsed_time`, heart rate, power, load fields).
- `GET /activity/{id}/file` returns the original upload (usually FIT, possibly gzip-compressed). Activities without an upload answer 404.
- `GET /activity/{id}/streams.json?types=...` returns `[{type, data, data2?}]`. `latlng` carries latitude in `data` and longitude in `data2`.
- `GET /athlete/{id}/wellness?oldest=&newest=` returns one object per day with `id` = `YYYY-MM-DD`.
- 429 on rate limiting, 401/403 on bad credentials.

## Goals / Non-Goals

**Goals:**
- One isolated adapter module that is the only code aware of intervals.icu URLs and payload shapes.
- Import goes raw first, then normalized via pure functions, so the same functions rebuild normalized data from raw.
- A single background writer for all sync work.

**Non-Goals:**
- Parsing FIT files. The original file is stored opaque; streams come from the intervals.icu streams endpoint. FIT parsing can come later from the stored files.
- Activity list or detail screens and activity API endpoints (change `activity-log`).
- Training-load calculation (change `training-load-dashboard`). Wellness CTL/ATL are stored as delivered.
- A UI for sport mappings or for entering credentials.
- Pushing anything to intervals.icu (change `weekly-planner`).
- Refetching streams of an activity that was edited at the source. Only the summary is replaced; details are fetched once.

## Decisions

### D1. Module layout
- `app/integrations/intervals.py`: `IntervalsClient` over `httpx.Client` (injectable transport), Pydantic models for the payloads it uses, rate limiting and retry classification. No DB access.
- `app/domain/training.py`: ORM models `Activity`, `ActivityStream`, `WellnessDay`, and pure normalizers `activity_from_payload`, `streams_from_payload`, `wellness_from_payload` (payload in, plain values out; no I/O).
- `app/sync/service.py`: sync steps (initial, poll, history listing, detail download) that combine client, raw storage, normalizers and the DB. Takes a clock.
- `app/sync/worker.py`: the background thread and its trigger.
- `app/api/sync.py`: `GET /api/sync/status`, `POST /api/sync`.
*Why:* follows docs/engineering.md (pure core, thin edges; one router per capability) and keeps the provider swappable, per the risk noted in the bootstrap design.

### D2. Credentials and configuration
New settings: `intervals_athlete_id: str | None`, `intervals_api_key: SecretStr | None`, `intervals_poll_minutes: int = 15` (`TB_INTERVALS_*`). Sync is enabled only when both credentials are set. `SecretStr` keeps the key out of reprs; the client sets auth itself and never logs headers; status reports only `configured: bool`.
*Alternative:* storing the key in SQLite via a Settings form. Rejected by the user: the secret would land in the DB and in backups.

### D3. Schema
- `activity`: `id` (source ID, PK), `source`, `external_type`, `start_time` (UTC), `utc_offset_s`, `name`, `distance_m`, `moving_time_s`, `elapsed_time_s`, `elevation_gain_m`, `avg_hr`, `max_hr`, `avg_power_w`, `raw_json`, `detail_status` (`pending` | `done` | `none` | `failed`), `detail_attempts`, `fetched_at`. FK (`source`, `external_type`) -> `sport_mapping`.
- The sport is **not** stored on the activity. It is read through the mapping join, so a mapping change applies to stored activities with no update step (spec: Mapping change applies to stored activities). Import calls `resolve_sport` first, which guarantees the mapping row exists.
- `activity_stream`: `activity_id` (PK, FK cascade), `sample_count`, one nullable BLOB column per channel: `time`, `lat`, `lng`, `altitude`, `distance`, `heartrate`, `watts`, `cadence`, `velocity`.
- `wellness_daily`: `date` (PK), `resting_hr`, `hrv`, `sleep_s`, `sleep_score`, `weight_kg`, `ctl`, `atl`, `raw_json`, `fetched_at`.
- `sync_state`: a single row: `initial_completed_at`, `history_listed_before` (date cursor of the history listing), `history_complete`, `last_success_at`, `last_error`, `last_error_at`, `auth_failed`.
Only summary fields needed soon are columns; anything else stays in `raw_json` and a later migration can promote it.

### D4. Stream encoding
Each channel is a little-endian array compressed with zlib: `float64` for `lat`/`lng` (sub-metre precision), `float32` for the others. Python's stdlib `array` + `zlib`, no numpy.
*Alternatives:* one row per sample (about 10M rows/year, rejected in the bootstrap design); JSON per activity (larger, slower to decode).

### D5. Raw data
- Activity and wellness payloads: verbatim JSON in `raw_json`.
- Original file: `raw/fit/YYYY/MM/<id>.fit`. Gzip is detected by magic bytes and decompressed; a non-FIT original keeps its detected extension (`.gpx`, `.tcx`).
- Streams payload: `raw/streams/YYYY/MM/<id>.json.gz`.
- An activity deleted at the source is deleted locally together with its stream row and raw files, so a rebuild cannot bring it back.
- `rebuild_normalized(session, data_dir)` reruns the normalizers over the raw data (spec: Rebuild from raw).

### D6. Sync phases
1. **Initial** (until `initial_completed_at` is set): list activities and wellness for the last 90 days (UTC dates), upsert them, download details for those activities newest first, then set `initial_completed_at`.
2. **History listing**: list activities and wellness in yearly windows backwards from the start of the initial window, storing summaries with `detail_status = pending`. Stop at 2000-01-01 (no GPS recordings exist earlier), then set `history_complete`. Listing is cheap (about 25 calls), so the whole history appears in counts quickly.
3. **Detail backfill**: download file and streams for `pending` activities ordered by `start_time` descending. Resuming after a restart is implicit: `done` rows are skipped.
4. **Poll** (every `intervals_poll_minutes`): re-list activities for the last 30 days and wellness for the last 7 days. Changed payloads replace the row; activities missing from the window are deleted; new activities become `pending` and their details are fetched right away.
Backfill is complete when `history_complete` is set and no `pending` rows remain.

### D7. One background worker thread
A daemon thread started in the lifespan only when sync is configured, stopped on shutdown through a stop event. Loop: run the due poll (or the initial sync), then process pending details one at a time until none remain, the next poll is due, or stop is requested; then wait on a trigger event with a timeout until the next poll. `POST /api/sync` sets the trigger event: the response is 202 with `started` or `already_running`, and 409 when sync is not configured. A thread fits the existing sync SQLAlchemy code, and one worker means one writer (bootstrap risk: SQLite write contention).
*Alternatives:* asyncio task with an async client (would need async DB access or thread hops anyway); APScheduler (a dependency for one timer).

### D8. Rate limiting and errors
- At most 1 request per second (a minimum gap between requests, enforced in the client).
- 429 and 5xx: back off with `Retry-After` when present, otherwise exponentially from 30 s, capped at 15 min, then retry the same step.
- 401/403: set `auth_failed`, record the error, stop syncing until a manual trigger or restart. No data changes.
- 404 on the file or streams of an activity: `detail_status = none` (manual entries have no recording).
- Other errors on one activity: increment `detail_attempts`; after 3 attempts set `failed` and move on.
- Errors are logged with method, path and status, never with headers.

### D9. Settings screen
`/settings` shows: configured or not (when not, the names `TB_INTERVALS_ATHLETE_ID` and `TB_INTERVALS_API_KEY` and where to set them), running indicator, initial sync state, backfill progress (oldest imported date, pending count), last successful sync, last error, activity and wellness counts, and one "Sync now" button. It refreshes the status every 5 s while open. API access goes through `src/lib/api.ts`.

### D10. Fixtures and contract tests
`backend/scripts/record_intervals_fixtures.py` is run once by the user with their credentials (it is the only code that talks to the network, outside tests). It saves a small sample to `backend/tests/fixtures/intervals/`: the activity list for a short window, streams of one outdoor GPS activity with power and one indoor activity, and a few wellness days. It anonymizes before writing: names replaced, coordinates shifted to a fixed fake origin, streams truncated to 120 samples, IDs kept. Original files are not recorded; tests use a small synthetic byte blob, since FIT is not parsed. Contract tests run the client against these fixtures through `httpx.MockTransport`.

### D11. Missing sport mappings
After the first real sync the unmapped types appear as `auto` rows (`GET /api/sport-mappings`). Their names for padel, disc golf and orienteering are confirmed then and added by a migration that inserts defaults and updates only `auto` rows, never user overrides.

Confirmed from the first real sync: padel arrives as `Padel` and disc golf as `Golf` (all real Golf activities are disc golf), both mapped by migration 0004. Orienteering has no intervals.icu type: it arrives as `Run` or `TrailRun` and gets no mapping. It needs a per-activity manual sport override, planned for `activity-log`. `Hike`, `Walk` and `IceSkate` stay `auto` -> `other` (no catalog sport fits).

## Risks / Trade-offs

- [intervals.icu payload shapes differ from the assumptions above] → Record real fixtures first (task 1) and model only the fields used; unknown fields are ignored, and the full payload is kept in `raw_json`.
- [Undocumented rate limits] → 1 request/s plus backoff on 429. A full backfill of about 3000 activities (2 calls each) takes under 2 hours, which is acceptable for a one-time job.
- [Disc golf or orienteering may arrive under a generic type shared with other sports] → The mapping is per type, so they would map together. Recorded as an open question; the fix would be a per-activity override in `activity-log`, not in this change.
- [Disk use of raw files] → Originals and gzipped streams are a few MB per activity at most; years of history fit easily on the 1 TB server.
- [Deleting locally what was deleted at the source loses data if the deletion was a mistake] → intervals.icu is the source of truth; only the 30-day window is checked, so older history is never deleted by a poll.
- [Thread and lifespan interaction in tests] → The worker does not start when credentials are unset (the test default); sync steps are tested directly with a fake clock and a mock transport.

## Migration Plan

Additive migrations only (new tables, new mapping rows). On first start with credentials set, the initial sync begins automatically. Rollback: stop the service, restore the backup of the data directory, check out the previous version.

## Open Questions

- Exact intervals.icu type names for padel, disc golf and orienteering. Answered (D11): `Padel`, `Golf`, and orienteering has no type of its own.
- Orienteering shares `Run`/`TrailRun` with plain runs; resolved later by the per-activity override in `activity-log` (see D11).
