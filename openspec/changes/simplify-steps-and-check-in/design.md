# Design

## Context

See proposal.md - Why. `steady` lives in steps (JSON in `planned_workout.steps` and `workout_template.steps`), in `activity_segment.type` and in `segment_correction.type`. `StepsJSON` validates on read, so one unconverted step would make a whole week fail to load. The plan match compares time and intensity, never types, so scores do not change. The push state compares `revision` with `pushed_revision`.

## Goals / Non-Goals

**Goals:** no row with `steady` survives the migration; no visible change besides the names.

**Non-Goals:** renaming "Warm up" to something wider; changing intensity detection; a new push of converted workouts.

## Decisions

### D1. Five types
`StepType` loses `steady`; so do `CUE`, the untyped-line rule in `_line`, the TypeScript unions, `STEP_TYPES`, the chips, the profile and the `--step-steady` token. An easy continuous step is now sent with `intensity=warmup`, so a Garmin watch shows it as a warm-up. That is accepted by the user.

### D2. Classification
```
work = zone >= 3
no work             -> all known segments warmup
before first work   -> warmup
after last work     -> cooldown
low between work    -> rest
work                -> interval
no intensity        -> other
```
The 30-minute limit for edges (`EDGE_MAX_S`) and the exception for a single zone 3 block existed only to choose `steady` and go. `DETECT_VERSION` becomes 2, so the normal path recomputes every activity.

### D3. Migration `0023`
Plain SQL and JSON in the migration, without importing app code, which will change later:

- Steps, nested repeats included: no target -> `other`; mode `zone` with `low` of at most 2 -> `warmup`; everything else -> `interval`. An absolute target (watts, bpm, pace) becomes an interval without looking up thresholds: whoever types exact numbers means work, and thresholds are not a migration's business.
- `revision`, `pushed_revision` and `updated_at` stay, so no week turns to "Not pushed".
- `activity_segment`: `steady` with intensity NULL -> `other`; else by zone. The zone rule (`zone_of`, nearest of the `ZONE_IF` values) is copied as one threshold between zones 2 and 3. This bridges the time until D2 recomputes the row; both must agree, which a test checks.
- `segment_correction`: rows with `steady` are deleted; the computed type shows. They carry nothing else.
- `check_in`: a true `unwell` puts "Ill or injured" before the note (joined with ". ", cut to 500 characters), then the column is dropped with `batch_alter_table`.
- Downgrade restores the column as false and leaves the types: `steady` cannot be told apart any more.

Alternative: accept `steady` on read and map it. Rejected: the type would live on in every reader.

### D4. Illness from the calendar
`api/readiness.py` asks for a season event of type `illness` with `start_date <= today <= end_date` and passes `ill` to `readiness.total` (`UNWELL_MAX` becomes `ILL_MAX`). Saving an event on another screen needs no push: Dashboard and Today read readiness on every open and return.

### D5. MCP
The instructions say: respect an illness event or a note that reports illness or injury; an easy continuous session is one warm-up step, any other one interval step, for example padel as one interval step of 90 minutes at heart-rate zone 3. The example in the `change_workouts` description changes the same way, and `check_ins` loses the flag. A client that still sends `steady` gets a validation error naming the allowed types.

## Risks / Trade-offs

- [An easy ride of 3 hours shows as "Warm up"] -> the user's explicit choice; the profile height still shows the intensity.
- [Conversion misses a nested or odd step] -> the migration test covers repeats, templates, all target modes and none, and afterwards reads every row through `StepsJSON`.
- [The sync writes while the migration runs] -> migrations run before the worker starts.

## Migration Plan

Back up the database, deploy; `0023` runs at start. Rollback: the former image with the backup.
