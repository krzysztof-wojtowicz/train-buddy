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

## User data tables

Entered by the user, never written by sync or rebuild: `activity_annotation`, `planned_workout`, `workout_template`, `plan_week_push`, `segment_correction`, `season_event` (races, trips and other events), `week_plan` (focus, target and note per week), `goal`, `athlete_notes` and `athlete_profile`.
