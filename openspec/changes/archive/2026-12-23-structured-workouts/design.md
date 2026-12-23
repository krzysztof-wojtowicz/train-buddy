# Design

## Context

See proposal.md (Why). Current state that shapes the approach:
- `PlannedWorkout` (`domain/plan.py`) has `description` (text, default ""), manual values, `revision` and the push columns. Any update bumps `revision`, which marks the week `not_pushed`. The latest migration is `0012_activity_name`.
- `domain/workout_text.py` parses the description into `Estimate(duration_s, load, complete, ignored_repeats)`. `ZONE_IF` holds the zone intensities. `_workout_out` in `api/plan.py` computes the estimate on every read, it is never stored. `POST /plan/estimate` takes `{description}`.
- `event_body(w, sport)` in `domain/plan.py` sends `w.description` verbatim.
- `activity.raw_json` holds the verbatim intervals.icu payload, including `icu_ftp` and `threshold_pace`. `zones_from_payload` treats `threshold_pace` as a speed in m/s (zones are `% x threshold / 100`). Hidden activities are excluded with `ActivityAnnotation.hidden.is_not(True)`. In the recorded fixture, runs have `threshold_pace: null` and rides `icu_ftp: 200`.
- The payload also carries `lthr`, `icu_hr_zones` (bpm upper bounds, e.g. `[157, 167, 176, 186, 191, 197, 206]`), `icu_power_zones` (% of FTP upper bounds, last `999`) and `pace_zones` (% of threshold pace). The athlete has now set threshold pace for runs in intervals.icu. Activities store `distance_m` and `moving_time_s`.
- intervals.icu workout text (checked against the forum quick guide):
  - lengths `15m`, `1h30m`, `90s`, `1km`, `400mtr`
  - targets `Z2`, `75%`, `220w` (power); `Z2 HR`, `85% LTHR`; `Z2 Pace`, `90% Pace`, `4:30/km Pace`, `3:35-3:25/km Pace`, `/100m`
  - modifiers `press lap` and `intensity=warmup|interval|rest|recovery|cooldown`
  - text before the length is the cue; a repeat is `Nx` on its own line between blank lines, never nested
- Frontend: `WorkoutForm.svelte` (on `Dialog`, `DateRangePicker single`, `SportPicker`) with a description textarea, debounced `estimateWorkout(text)` and ignored-repeat warnings. It has a read-only mode for past dates. The planned tile is rendered in `routes/planner/+page.svelte`. Shared controls: `Segmented`, `Button`, `Card`, `Message`, `Num`.

## Goals / Non-Goals

**Goals:**
- One pure module owns steps: validation, estimate, segments and text. The API, push and preview all call it.
- The estimate stays computed on read, so new thresholds apply to every workout without a backfill.
- Templates reuse the step model and validation unchanged.

**Non-Goals:**
- Parsing existing text into steps.
- Per-date thresholds (the current settings are used for past and future workouts alike).
- Percent targets and zone ranges (removed after the first review; zones and absolute values only).
- Manual duration and load (removed after the first review; the estimate is the only source).

## Decisions

Revised after the first review of the implemented groups 1-5 (groups 6-8) and again after the first real push (groups 10-11).

### D1. Step model (JSON in a text column)
```
Step    = {kind:"step", type:"warmup"|"interval"|"rest"|"cooldown",
           length:{unit:"s"|"m", value:int>0} | {unit:"lap", value:int>0 = 600}, target:Target|null}
Repeat  = {kind:"repeat", count:2..99, steps:Step[1..20]}
Target  = {kind:"hr"|"pace"|"power", mode:"zone", low:1..7, high:null}
        | {kind:"hr"|"pace"|"power", mode:"absolute", low:number>0, high:number|null}
steps   = (Step|Repeat)[0..50]
```
Pydantic models with a `kind` discriminator live in `domain/workout_steps.py`, and the API reuses them. Validation rules:
- A zone is a single integer 1-7; `high` must be null.
- `absolute` hr is bpm, pace a speed in m/s (SI, like the payload), power watts. Values are finite and above zero.
- `high`, when present, must be at least `low`. For pace this means the faster speed, so "3:35-3:25" is stored as low 4.651, high 4.878.
- The lap length's value is its planned time in seconds. It defaults to 600 when missing, so lap steps stored by `0014` without a value read as 10 minutes and no migration is needed. The `press_lap` flag is gone.

The column is `steps TEXT NOT NULL DEFAULT '[]'`, validated on write and parsed on read.
*Alternative:* `workout_step` rows with an order column and a parent. Rejected: steps are always read and written whole with their workout, and a JSON column keeps templates identical.

### D2. Migrations
`0013_structured_workouts` (done, unchanged):
- `planned_workout` gets `note TEXT NOT NULL DEFAULT ''` and `steps TEXT NOT NULL DEFAULT '[]'`.
- `UPDATE planned_workout SET note = description`, then `description` is dropped with `batch_alter_table` (SQLite).
- New table `workout_template` (`id`, `sport_key` FK, `name`, `note`, `steps`, `manual_duration_s`, `manual_load`, `created_at`).
- `revision` is not touched, so pushed weeks stay `pushed`.

`0014_steps_v2` (new, because 0013 may already have run on the server):
- Drops `manual_duration_s` and `manual_load` from `planned_workout` and `workout_template` with `batch_alter_table`.
- Rewrites stored steps in Python: a percent target becomes `null`, a pace zone stays, a zone range keeps its low zone, `press_lap: true` turns the length into `{unit:"lap"}`, and the `press_lap` key is removed.
- `revision` is not touched. Downgrade re-adds the manual columns empty and leaves steps as they are.

### D3. Thresholds and zones
**Athlete settings (round 3).** `IntervalsClient.athlete()` reads `GET /athlete/{id}` and keeps its `sportSettings` list. Each sync run (initial, poll, manual) calls it once through `_optional`, so a failure keeps the stored copy. It is stored verbatim in a new single-row table `athlete_settings(id=1, raw_json, fetched_at)` (migration `0015_athlete_settings`). An entry's family is the family of the first of its `types` that `SportMapping` maps for source `intervals`. Fields read per entry: `ftp`, `lthr`, `threshold_pace`, `hr_zones`, `power_zones`, `pace_zones`. Their names and units (threshold pace as m/s, power and pace zones as % upper bounds, HR zones as bpm upper bounds) are confirmed against a recorded fixture: `scripts/record_intervals_fixtures.py --athlete` writes an anonymized `athlete.json` (only `sportSettings` with those fields and `types`). `thresholds()` takes each value from the settings of the family first and falls back to the activity rule below for values the settings lack.

**Activity fallback.** `thresholds(session, family) -> Thresholds` lives in `api/plan.py` as a thin query helper over the pure `pick_thresholds(payloads)` and `average_speed(rows)` in `domain/workout_steps.py`.
- `Thresholds(ftp, lthr, threshold_pace, hr_zones, power_zones, pace_zones, average_speed)`, all optional (zones as tuples, empty when unknown).
- Visible activities of the family, newest `start_time` first. Each of `icu_ftp`, `lthr`, `threshold_pace`, `icu_hr_zones`, `icu_power_zones` and `pace_zones` comes from the first activity that reports it, so they can come from different activities.
- `average_speed` is `sum(distance_m) / sum(moving_time_s)` over visible activities of the family started in the last 56 days, counting only rows with both values above zero. None when the sum is zero.
- `zones(th) -> {hr, power, pace}`: lists of `{zone, low, high}` with `low` the previous upper bound plus one unit (bpm and watts: +1, as intervals.icu shows them; speeds: the previous bound itself) and the first zone starting at 0. Power bounds are `% x ftp / 100` rounded to watts; pace bounds are `% x threshold_pace / 100` as speeds. The top bound `999` (or any bound above 300 %) is open: `high: null`. Power zones need `ftp` and pace zones need `threshold_pace`, otherwise they are empty.
- Thresholds are looked up once per request and per family, as before.

### D4. Estimate and segments (pure)
`estimate(steps, thresholds) -> Estimate | None` returns `None` for empty steps. Otherwise it returns `Estimate(duration_s, load, complete, missing, segments)` with `Segment(type, duration_s | None, intensity | None)`. Repeats are expanded count times.

Speed of a distance step:
- absolute pace: the mean of low and high;
- pace zone: the middle of that zone's speed bounds; its high bound for zone 1 (which starts at 0) and its low bound for the open top zone; unknown when there are no pace zones or the zone is not among them (adds `threshold_pace`);
- anything else: `average_speed` (adds `average_speed` when unknown).

Intensity:
- zone of any kind: `ZONE_IF` (0.50 ... 1.50), as before;
- bpm: mean / `lthr` (adds `lthr` when unknown);
- watts: mean / `ftp` (adds `ftp`);
- absolute pace: mean speed / `threshold_pace` (adds `threshold_pace`).

A lap step counts its planned time like a time step. Any step without duration or intensity makes `complete` false. `missing` is deduplicated in first-seen order. Load is `round(sum(h x i^2 x 100))`.

### D5. Text generation (pure)
`workout_text(note, steps, family) -> str`:
- **Note:** each line starting with `-` gets that dash replaced by `•`. Each line matching `\d+x\s*$` gets `.` appended. CRLF is normalized first.
- **Step line:** `- {Cue} {length} {target} intensity={type}`, with single spaces and no empty parts.
  - Cues: Warm up, Interval, Rest, Cool down.
  - Time: h/m/s with zero parts dropped (`1h30m`, `15m`, `1m30s`).
  - Distance: `{km}km` when divisible by 1000, otherwise `{m}mtr`.
  - Lap: its planned time, then `press lap` (`10m press lap`). intervals.icu gives a step without a length zero time and Garmin drops it (first push, 2026-12-23).
- **Targets:**

  | Kind | Zone | Absolute |
  |---|---|---|
  | power | `Z2` | `220w` / `200-240w` |
  | hr | `Z1 HR` | `150bpm HR` / `150-160bpm HR` |
  | pace | `Z2 Pace` | `m:ss/km Pace`, range `slow-fast/km Pace` |

  Absolute pace is rounded to whole seconds. Swim sports use `/100m` instead of `/km`.
- **Open top zone:** when the athlete's zones for that kind are known and the target zone has an open upper bound (D3), the target is written as its lower bound as an absolute value (`301w`, `190bpm HR`, `3:05/km Pace`). `workout_text` takes the family's `Thresholds` for this; `event_body` gets them from the push code.
- **Repeat:** a blank line, `{count}x`, its step lines, a blank line. Consecutive blank lines collapse to one, and leading or trailing ones are stripped.
- **Description:** the note, a blank line, then the steps text. The blank line is dropped when either part is empty.

`event_body` calls it and no longer sends `moving_time` or `icu_training_load`.

### D6. API
- `WorkoutIn` and `TemplateIn`: `note: str (<=4000)` and `steps`; `manual_duration_s` and `manual_load` are removed. `WorkoutOut` drops the manual fields; its `duration_s` and `load` are the estimate's values or null.
- `POST /plan/estimate` takes body `{sport_key, steps}` and returns `Estimate | None`, with thresholds of the sport's family.
- `GET /plan/zones?sport_key=` returns `{hr, power, pace, lthr, ftp, threshold_pace}` from D3; unknown sport is 422.
- Templates: `GET /plan/templates`, `POST /plan/templates` (201), `DELETE /plan/templates/{id}` (204/404). The list is ordered by `FAMILIES` order, then name, case-insensitive.
- Validation errors stay FastAPI's 422 `detail` list. The client turns it into one readable line, e.g. "Name: required" (`errorText(detail)` in `api.ts`).

### D7. Builder UI
`lib/StepBuilder.svelte` binds `steps` and takes `family` and `zones`.
- **State:** a flat path of the expanded entry (`[i]` or `[i, j]`), so only one block is open at a time.
- **Blocks:** a collapsed block is a button with a 4 px left bar in its type color (D8 colors) and the summary. A lap step reads "10 min until lap". The expanded block offers:
  - `Segmented` for type and for length (Time | Distance | Lap),
  - a length field (time in minutes, distance in meters) as `type="text" inputmode="decimal"` bound to a local string, so it can be cleared; it commits on input when it parses to a number above zero, and resets to the stored value on blur otherwise,
  - `Segmented` for target (None | HR | Pace | Power) and for mode (Zone | Absolute),
  - a zone picker `lib/ui/ZonePicker.svelte`: a trigger button and a popover list in the `SportPicker` pattern (keyboard and Escape included), each row a zone swatch (`--zone-N`) and "Z2 · 158-167 bpm" / "Z2 · 111-150 W" / "Z2 · 5:10-4:45 /km", an open top zone as "Z7 · 301+ W", or Z1-Z7 when the list is empty; no native `<select>`,
  - absolute: "From" and optional "To" fields with the unit as suffix (bpm, W, /km, /100m), pace as `m:ss` text,
  - up/down and Remove buttons.
- **Defaults:** the dialog for a new workout and "+ Step" on an empty list create `warmup 900 s` at zone 1 of power for the ride family and of hr otherwise; while the dialog's steps are still the untouched default, a sport change swaps that default warm-up. A lap length prefills 600 s. A new step clones the previous one, taking the last step inside a trailing repeat. A repeat is `5x [interval 180 s, rest 120 s]` with no targets.
- **Field styles:** one shared input padding for text and number fields (`--field-pad-x`), used by `Num` and the length/value fields.
- **Estimate:** a debounced preview (300 ms) via `estimateWorkout(sport_key, steps)`. Zones load once per sport via `getZones(sport_key)`.
- **Text helpers:** `lib/steps.ts` holds `summary(step, family)`, the `m:ss` ⇄ speed conversion and `zoneLabel(zone, kind, family)`, with unit tests.

### D8. Profile
`lib/ui/WorkoutProfile.svelte` takes `segments` and `height`. It is an SVG of rects: width is proportional to duration, a missing duration uses 2% of the total with a minimum of 1 unit.
- **Zone of a segment:** the nearest `ZONE_IF` value to its intensity (Z1-Z7), none without intensity.
- **Height:** the zone's index / 7, with a 10% minimum for a segment without intensity.
- **Color:** warmup `--step-warmup` (blue), cooldown `--step-cooldown` (green), rest `--step-rest` (grey), interval `--zone-N` for its zone, a cool-to-warm ramp from Z1 to Z7, or `--step-rest` without a zone. The tokens are added to the theme with light and dark values.

The dialog draws it 48 px high above the step list, the planned tile 16 px from `workout.estimate.segments`.

### D9. Workout dialog layout and templates
- **Header:** the title on the left and "From template" (ghost button, only for a new workout) on the right in the dialog header row.
- **Body:** a full-width row with the date picker and the sport picker in a two-column grid (`1fr 1fr`, each control stretched to its column) without labels (aria-labels kept), then name, then note, then a "Steps" heading, the profile, the builder, and the estimate.
- **Estimate:** two figures in a row, duration ("1 h 25 min") and load, each with a small caption, plus an "incomplete" badge when incomplete and the missing-value hints below.
- **Messages:** `Message` blocks get a vertical margin so they never touch fields.
- **Templates popover:** a plain list of buttons grouped by family; the sport icon takes the sport color (`--sport-*` as in `SportIcon`); the delete control is a red ✕ that turns into a red "Confirm" on the first press. Escape closes the popover only. "Save as template" stays in the footer.
- **Date picker:** `DateRangePicker single` gets a compact variant: month title with arrow buttons, one-letter weekday initials, borderless day cells, a filled circle for the chosen day and a ring for today, and no footer. The range mode on the activities page keeps its look.

### D10. Drag and drop
Native HTML5 drag is replaced by pointer events: `pointerdown` on the block handle, then `pointermove`, `pointerup` and `pointercancel` listeners on `window` (not pointer capture, because a step's element is recreated when it moves into or out of a repeat), so it also works on touch. Below a repeat's last step, a pointer more than 16 px right of the repeat's left edge places the step inside the repeat.
- While dragging, a floating copy of the block follows the pointer (`position: fixed`, translated by the pointer delta), and the source becomes a greyed placeholder.
- On each move the target path is computed from the pointer's position against the other blocks' midpoints, and the list is previewed with `moveTo` applied, keyed by stable ids so Svelte `animate:flip` (150 ms) slides the other blocks aside.
- Release commits the previewed list; Escape or a release outside the list cancels and restores it.
- Stable ids are generated client-side for each entry when steps load (a `WeakMap` from entry to id, never sent to the API).
- **Planner tiles (round 3):** dragging a planned tile between days uses the same model: a floating tile follows the pointer, the day under it (from today on) shows a greyed placeholder at the drop position with `animate:flip` on its tiles, a refused day shows none, release saves through the existing move request and cancel restores. The pointer bookkeeping (start, move, end, cancel on Escape) is shared in `lib/pointer-drag.ts` when that is smaller than two copies; the slot logic stays with each list.

- **Order within a day (round 4):** `planned_workout` gets `position INTEGER NOT NULL DEFAULT 0` (migration `0016_workout_position`). The move request takes an optional `position`, the 0-based index among the target day's planned workouts (deleted ones not counted); the server renumbers that day's workouts 0..n-1 with the moved one at that index. Days list planned workouts by `position`, then `id`. A new workout goes last. Position changes do not bump `revision` (not pushed content). The drop slot computed for the placeholder is the position sent.
- **Day form (round 4):** the projected form is shown in italics instead of with a "Projected" label; past form in regular type.

## Risks / Trade-offs

- [First real push, 2026-12-23, task 9.1] intervals.icu parsed every generated form: `press lap`, `bpm HR`, pace ranges, HR and pace zones. Findings, handled in groups 10-11: a lap step without a length got zero time and Garmin dropped it (now sent with its planned time); power `Z7` expanded to 301-1998 W and Zwift aimed at 965 W (open top zone now sent as its lower bound); an HR-target warm-up became "free ride" on Zwift (the ride default warm-up now targets power). The run reached the watch with structured targets and ranges; the ride reached Zwift with all steps. Only the run went to Garmin, which depends on the athlete's intervals.icu Garmin upload settings, not on this app.
- [Second real push, 2026-12-23, task 12.1] After groups 10-11 the push refreshed intervals.icu, Garmin and Zwift. On the watch the warm-up until lap arrived with its planned 10 min and ended on lap press; the power zone 7 interval read as its lower-bound watts; the ride warm-up in Zwift targets power, not free ride. Routing (Zwift only indoor rides, everything else Garmin) is an intervals.icu connection setting per activity type (`VirtualRide` for indoor rides), not something this app controls.
- [Thresholds and the average speed from recent activities change the estimate of past workouts] → Accepted: the estimate is a planning aid, and done load always comes from activities.
- [The average speed of a family mixes easy and hard sessions] → Accepted for planning; a distance step with a pace target uses that pace instead.
- [Dropping manual values loses any values typed before] → Accepted by the user; the estimate replaces them.
- [`threshold_pace` unit assumed m/s] → Checked in task 1.3 against `zones_from_payload`.

## Migration Plan

Deploy runs `0013` and `0014` (if not yet applied) and `0015` at startup. Pushed weeks stay `pushed`. Rollback means downgrading `0014` and `0013` plus the previous build; manual values and percent targets are not restored, and the previous build cannot read lap steps, so they must be deleted or edited before rolling back.

## Open Questions

- Whether a lap step with a planned time (`10m press lap`) reaches the watch as a lap-button step. Task 12.1 checks this.
