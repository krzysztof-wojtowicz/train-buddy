# Design

## Context

See proposal.md for the motivation and the specs (`training-plan`, `plan-push`, `planner`) for the required behavior. Relevant current state:

- `app/domain/load.py` has the pure load rules: `activity_load`, `local_day`, `daily_series(day_loads, start, end)` (seeds CTL/ATL from the whole history) and `weekly_totals`. `app/api/load.py` builds `(local day, effective sport, moving s, load)` for every activity in `_loads(session)` with one query (effective sport = `coalesce(annotation.sport_key, sport_mapping.sport_key)`), computed on read, nothing stored.
- Sports carry `family` and `indoor` (`sport` table). Families: run (run, trail_run, orienteering), ride (ride, indoor_ride), swim, racket (padel), target (disc_golf), gym (strength, mobility), other.
- `IntervalsClient` (`app/integrations/intervals.py`) only reads: `_get` enforces a 1 s gap between requests, backs off on 429/5xx, raises `IntervalsAuthError` on 401/403 and logs failures as `GET <path> -> <status>` (no key, no headers). It is created in `main.py` only when credentials are configured and is used by the `SyncWorker` thread. `POST /api/sync` answers 409 "Sync is not configured" when there is no worker.
- intervals.icu events API (OpenAPI at `intervals.icu/api/v1/docs`, read on 2026-12-20): `POST /athlete/{id}/events` (create, returns the Event with integer `id`), `PUT /athlete/{id}/events/{eventId}`, `DELETE /athlete/{id}/events/{eventId}`. Event fields used: `category` (`WORKOUT`), `start_date_local` (`2026-12-22T00:00:00`), `type`, `name`, `description` (native workout text, parsed by intervals.icu into `workout_doc`, load and time), `moving_time`, `icu_training_load`, `indoor` (bool), `external_id`. Bulk upsert by `external_id` exists but is documented as matching only events of the same OAuth application, which an API key is not, so it is not used.
- The frontend has `formatDuration`, `isoDate`, `weekStart`, `weekDays` and `formatWeekRange` in `src/lib/locale.ts`, and one typed client `src/lib/api.ts`. `/api/sync/status` reports whether sync is configured.

## Goals / Non-Goals

**Goals:**
- Every plan rule (estimate, matching, status, totals, projection, push diff) is a pure function tested on its own.
- Status, matching and projection are computed on read, like load: no hooks in sync, feedback or override code.
- A push is idempotent and touches only events train-buddy created.

**Non-Goals:**
- Reading intervals.icu events back (no import, no reconciliation beyond 404 handling).
- A full workout-text parser: only what the estimate needs; the text itself is passed through to intervals.icu unchanged.
- Background or automatic push, retries of failed pushes without user action.

## Decisions

### D1. Table `planned_workout` (migration `0008`)
Columns: `id` INTEGER PK; `date` DATE (local calendar date); `sport_key` FK `sport.key`; `name` TEXT; `description` TEXT (default ''); `manual_duration_s` INTEGER NULL; `manual_load` INTEGER NULL; `revision` INTEGER (starts at 1, +1 on every update); `event_id` TEXT NULL (intervals.icu event id); `pushed_revision` INTEGER NULL; `pushed_date` DATE NULL (date the event currently has in intervals.icu); `deleted` BOOLEAN default false; `created_at`, `updated_at` UTC. Index on `date`.
Table `plan_week_push`: `week_start` DATE PK, `pushed_at` UTC (last successful push of that week).
- Changed since push: `event_id IS NULL OR revision != pushed_revision`.
- Delete: a workout never pushed (`event_id IS NULL`) is deleted at once; a pushed one becomes a tombstone (`deleted = true`) until the push of the week containing `pushed_date` deletes its event, then the row is removed. Every read except push filters `deleted = false`.
- This is user data, not derived data: no FK to `activity`, untouched by sync and rebuild (spec: Plans are independent of sync).
*Alternatives:* a separate push-log table (more joins for the same three facts); an `updated_at > pushed_at` comparison (clock-based, breaks when two edits share a timestamp in tests).

### D2. Workout text estimate: `app/domain/workout_text.py`
`estimate(description) -> Estimate | None` with `Estimate(duration_s: int, load: int, complete: bool)`. Line rules (after `strip()`):
- Repeat header: matches `(?:.*\s)?(\d+)x$` (`3x`, `Main set 4x`). Sets the multiplier for the following step lines until a blank line or a non-step line.
- Step line: starts with `-`. Duration = first token matching `^(\d+h)?(\d+m)?(\d+s)?$` (non-empty). Target = first token matching `^\d+(-\d+)?%$` (midpoint of a range) or `^Z[1-7]$` (case-insensitive). Intensity = percent / 100 or `ZONE_IF = {1: .50, 2: .65, 3: .80, 4: .95, 5: 1.10, 6: 1.30, 7: 1.50}`. Other tokens (text, `rpm`, `km`) are ignored.
- A step without duration or without target makes the estimate incomplete; its duration still counts; load only from steps with both: `hours * IF**2 * 100`, summed, rounded once at the end.
- Any other line is ignored. No step line at all -> `None`.
Load is TSS-style (IF relative to the intervals.icu threshold the targets refer to), so it lands on the same scale as intervals.icu's own load of the done activity. `%` is read as % of threshold whatever the sport; HR or pace percentages give a rough figure, which is acceptable for planning.
*Alternatives:* use the load intervals.icu computes after a push (unknown before the push, and the projection must work for drafts); port the parser to TypeScript for the live preview (two implementations to keep equal; a debounced `POST /api/plan/estimate` is enough).

### D3. Plan rules: `app/domain/plan.py`
Plain dataclasses in, plain dataclasses out:
- `effective(manual_duration_s, manual_load, est) -> (duration_s | None, load | None)`: manual wins per field.
- `match_day(workouts, activities) -> dict[workout_id, activity_id]`: candidate pairs with equal family; sort by `(sport_key differs, abs(duration diff) or inf when the workout has no effective duration, workout id, activity start)`; greedy take, each side used once.
- `status(day, today, matched_moving_s | None, duration_s | None) -> Status`: rules from the spec, `MARGIN = 0.2`, inclusive (`abs(actual - planned) <= 0.2 * planned`).
- `projected_day_loads(day_loads, planned_open, today) -> dict[date, float]`: adds the effective load of every workout with status `planned` on days `>= today`. Workouts on days between today and the viewed week count too, so a future week builds on the plan before it. The result goes into the existing `daily_series`; days `>= today` are flagged `projected`.
- `push_ops(rows, week_start) -> list[Op]`: for live rows dated in the week: `create` (no `event_id`), `update` (changed since push), nothing otherwise; for tombstones whose `pushed_date` is in the week: `delete`. `week_push_state(rows, week_start)` -> `empty | pushed | not_pushed` from the same rows.
- `INTERVALS_TYPE = {run: Run, trail_run: TrailRun, orienteering: Run, ride: Ride, indoor_ride: VirtualRide, swim: Swim, padel: Padel, disc_golf: Other, strength: WeightTraining, mobility: Yoga, other: Other}`, fallback `Other`. Orienteering goes out as `Run` so the watch gets a run workout. A unit test pins that every catalog key has an entry.
- `event_body(workout, sport) -> dict`: `category=WORKOUT`, `start_date_local=f"{date}T00:00:00"`, `type`, `name`, `description`, `indoor=sport.indoor`, `external_id=f"train-buddy-{id}"`, plus `moving_time`/`icu_training_load` only when the manual value is set (otherwise intervals.icu computes them from the text).
*Alternatives:* store status and match results (invalidation in sync, override and feedback paths, same reason as training-load D3); match by time of day (plans have no time).

### D4. Writes in `IntervalsClient`
Generalise `_get` into `_request(method, path, *, json=None, missing=..., **params)`; `_get` keeps its behaviour. New methods: `create_event(body) -> str` (returns `str(id)`), `update_event(event_id, body)`, `delete_event(event_id)`. A 404 on update or delete raises a new `EventNotFound(IntervalsError)`. Logging stays `"<METHOD> <path> -> <status>"`, never the body or headers.
A `threading.Lock` in the client guards the gap check, the request and `_last`, so the 1 s gap holds across the sync thread and the push request; backoff sleeps happen outside the lock so a rate-limited sync does not block a push for minutes.
`main.py` stores the client on `app.state.intervals` (None when not configured) next to the worker.
*Alternatives:* a second client for pushes (two rate limiters against one account); bulk upsert by `external_id` (see Context: documented for OAuth apps only; single requests cost about 1 s each and a week holds around ten workouts).

### D5. API: `app/api/plan.py`
- `POST /api/plan/workouts`, `PUT /api/plan/workouts/{id}` (full replace, `revision += 1`), `DELETE /api/plan/workouts/{id}` (204; tombstone or hard delete per D1). Body: `date`, `sport_key`, `name` (1-200), `description` (<= 4000), `manual_duration_s` (> 0 or null), `manual_load` (>= 0 or null). Unknown sport -> 422 (checked against `sport`), unknown id -> 404. Responses carry `WorkoutOut`.
- `POST /api/plan/estimate {description}` -> `{duration_s, load, complete}` or `null`.
- `GET /api/plan/weeks/{monday}?today=YYYY-MM-DD` -> `{week_start, push_state, pushed_at, planned: {moving_time_s, load}, done: {moving_time_s, load}, days: [{date, load, ctl, atl, tsb, projected, workouts: [WorkoutOut & {status, activity: ActivityRef | null}], unplanned: [ActivityRef]}]}`. Non-Monday -> 422. `today` comes from the browser, as on the Dashboard.
- `WorkoutOut`: stored fields, `estimate`, effective `duration_s` and `load`, `pushed` (unchanged since push). `ActivityRef`: `id`, `name`, `sport_key`, `start_time`, `utc_offset_s`, `moving_time_s`, `load`, `load_method`.
- `POST /api/plan/weeks/{monday}/push` -> `{push_state, pushed_at, failed: [{workout_id, name, detail}]}`. No client -> 409 "Sync is not configured" (same as `POST /api/sync`). `IntervalsAuthError` -> stop, 502 with detail "intervals.icu rejected the credentials"; rows already sent stay recorded. Other `IntervalsError` per op -> listed in `failed`, the rest continues. Each successful op commits in its own short transaction (the endpoint opens sessions from `app.state.engine` as `app/api/sync.py` does, not the request-wide `SessionDep` transaction), so a failure mid-push keeps what was already sent recorded. `plan_week_push.pushed_at` is set only when `failed` is empty. The endpoint is a plain `def`, so FastAPI runs it in the thread pool.
- Activity query: `_loads` in `app/api/load.py` is extended into a shared helper returning id, name, start, offset, effective sport, moving time, load and method, so the planner and the load endpoints use one query. Projection uses the full history (same cost as `/api/load/daily`, measured at ~22 ms).

### D6. Planner screen
`src/routes/planner/+page.svelte` replaces the placeholder:
- Week from the `week` query parameter (`/planner?week=2026-12-28`), default `weekStart(today)`; prev/next/this week update it with `goto(..., {replaceState: false, keepFocus: true})`.
- Grid: seven columns on desktop (CSS grid), stacked days under 768 px (same breakpoint as the shell). Day header shows weekday, date and TSB, projected values in a muted style with a marker. Workout cards: sport name, name, `formatDuration`, load, status chip (`planned`, `done`, `modified`, `skipped`; skipped muted); a fulfilling activity under its card as a link to `/activities/{id}`; unplanned activities as plain rows.
- `src/lib/WorkoutForm.svelte` in a `<dialog>`: date, sport `<select>` (from `/api/sports`), name, description `<textarea>` (monospace), optional duration (minutes in the UI, seconds in the API) and load; estimate line below the textarea from `POST /api/plan/estimate`, debounced 300 ms, "estimate incomplete" when `complete` is false. Save, Delete (when editing), Cancel.
- Drag-and-drop: native HTML5 (`draggable`, `dragstart`, `dragover`, `drop`), no library. The dragged workout id lives in component state (not only `dataTransfer`) so vitest can fire the events in happy-dom. Drop -> `PUT` with the new date, then reload the week. Touch devices use the form's date field.
- Summary bar: planned vs done time and load, Sunday's CTL/ATL/TSB as whole numbers labelled projected when Sunday is projected, push state and last push time, and the Push button as the primary action. Push is disabled with a Settings link when `/api/sync/status` says not configured. A push response with `failed` shows an error listing the workout names.
- Every mutation reloads the week from the API instead of patching local state: one source of truth, statuses and projection stay right.
- `src/lib/api.ts` gains the plan types and calls; colours only from existing tokens (status chips reuse the existing accent and muted tokens).

## Risks / Trade-offs

- [A timeout on POST may have created the event remotely] → A retry can duplicate it. The duplicate is visible in intervals.icu and deletable by hand; `external_id` `train-buddy-<id>` identifies it.
- [The `indoor` flag may not be what makes Zwift pick up a workout] → The field exists on Event; the manual check in task 6.2 confirms the workout appears in Zwift and on Garmin. If it does not, the fix is in `event_body` only, with no spec change for the flag beyond its scenario.
- [Estimate differs from intervals.icu's own figure for the same text] → Shown as an estimate; the manual check compares a few workouts with the load intervals.icu shows after push. Manual values override it.
- [Contract fixtures for events are built from the documented example, not recorded] → Task 6.2 records one real create response (then deletes the event) and replaces the hand-built fixture.
- [Tombstones of workouts moved across weeks: the old event stays until the new week is pushed] → Stated in the spec (scenario Moved to another week); the event keeps its old date in intervals.icu meanwhile.
- [Two browser tabs editing the same workout] → Last write wins; single user, acceptable.
- [Sync holding the client's lock during a slow request] → The lock covers only the gap and one request (30 s timeout max); backoff sleeps are outside it.

## Migration Plan

Migration `0008` creates `planned_workout` and `plan_week_push`; nothing existing changes. Rollback: restore the pre-upgrade backup (README). Pushed events in intervals.icu carry `external_id` `train-buddy-<id>` and can be found and deleted there by hand if needed.
