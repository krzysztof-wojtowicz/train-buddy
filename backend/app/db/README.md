# Data layering rules

Data lives in three layers. Each layer is built only from the ones above it.

1. Raw: original source files (`<data_dir>/raw/<kind>/YYYY/MM/<id>.<ext>`, via `app.db.raw.store_raw`) and verbatim external API payloads. Never edited in place. A newer copy from the source replaces the stored one as a whole.
2. Normalized: relational tables holding the cleaned, source-independent form of the raw data. Always re-creatable from raw.
3. Derived: aggregates, training-load series, records. Computed only from raw and normalized data. Must be safe to delete and fully recompute, and a full recompute must equal the incremental result.

Rules for new code:
- Keep derived values in their own tables so they can be dropped without losing anything else.
- Never write user-entered data into derived tables.
- Schema changes go through Alembic migrations in `backend/migrations/versions/`; each runs in its own transaction at startup and a failure aborts startup.
- The engine (`app.db.engine.make_engine`) enables WAL and foreign keys on every connection.
- A transaction takes the write lock at its start and waits up to 30 s for another writer. Open one that only reads with `app.db.engine.read_session`: it never waits, and a write in it fails.
- Never call an external service inside a write transaction: load, close, send, then store.

## User data tables

Entered by the user, never written by sync or rebuild: `activity_annotation`, `planned_workout`, `workout_template`, `plan_week_push`, `segment_correction`, `season_event` (races, trips and other events), `week_plan` (focus, target and note per week), `goal`, `athlete_notes`, `athlete_profile`, `push_settings` (with the key that signs notifications), `push_device` and `calendar_address`.

## Imported once

`garmin_export_day` holds what a Garmin data export had for each day. It cannot be fetched again, so sync and rebuild only read it: `app.sync.store.set_wellness` uses it for values the source lacks. The import also adds missing days and values to `garmin_day`.
