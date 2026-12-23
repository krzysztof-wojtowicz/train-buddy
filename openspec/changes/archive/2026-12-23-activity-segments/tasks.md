# Tasks

## 1. Steady step type (spec: training-plan / Workout steps; plan-push / Workout text from steps; planner / Step rows, Workout profile)

- [x] 1.1 Backend: add `steady` to `StepType` and `_CUE` ("Steady"), written without `intensity=` like `other` (design D9). Write tests first: Steady step saved, Steady step. Existing step and push tests keep passing. Verify with the backend gates
- [x] 1.2 Frontend: `steady` in `api.ts` types, `steps.ts` LABEL and the StepBuilder type picker; token `--step-steady` in `tokens.css`; `WorkoutProfile` colors steady by zone like interval (design D9). Write tests first: Steady step type, Steady color by zone. Verify with the frontend gates

## 2. Segments domain (spec: activity-segments / Segment intensity, Detected segments, Segment classification, Device laps typed from the plan, Plan match score, Plan match formula)

- [x] 2.1 `app/domain/segments.py`: `signal()` per family with the Minetti GAP port from `streams.ts`, HR fallback and zone of nearest `ZONE_IF` (design D2, D3). Write tests first: Ride with power, Ride without power meter, No thresholds, plus GAP parity with the frontend on a few grade values. Verify with the backend gates
- [x] 2.2 `detect()`: per-second resample without pauses, 30 s median, zone hysteresis, the two merge passes, per-span averages (design D4). Write tests first on synthetic streams: Easy run is one segment, Interval ride, Short spike merged, Pause left out. Verify with the backend gates
- [x] 2.3 `classify()` and `plan_types()` (design D2, D5). Write tests first: Steady run, Intervals, Single tempo block, Long easy start, Unknown intensity, Structured workout recorded, Lap count differs. Verify with the backend gates
- [x] 2.4 `match()`: pairing device then detected, 100-part fallback, the formula, planned segments without duration dropped (design D8). Write tests first: Paired match, Approximate match, No score without plan, Perfect execution, Short interval, Too easy, Planned step without target. Verify with the backend gates and `pytest --cov=app` keeping `app/domain` at 85 % or more

## 3. Storage and recomputation (spec: activity-segments / Segment sources, Segments kept as derived data, Corrections are user data)

- [x] 3.1 Alembic migration: `activity_segment` (derived), `segment_correction` (user data, cascade), `activity.segments_key` (design D1, D6, Migration Plan). Add `segment_correction` to the user data tables in `backend/app/db/README.md`. Verify with an upgrade/downgrade test on a temp database and the backend gates
- [x] 3.2 Compute segments in `sync/store.py` after laps and streams are saved, and in the fill loop for activities whose `segments_key` differs from the current one (detection version + family thresholds fingerprint), including after an athlete settings sync; drop detected corrections when boundaries move (design D1, D6). Write tests first: Activity with laps, Activity without laps, Nothing to detect from, Earlier activities filled, New FTP, Recomputed equals computed, Rebuild keeps corrections, New detection drops detected corrections. Verify with the backend gates

## 4. Segments API (spec: activity-analysis / Laps API; activity-segments / Segment type correction, Activity profile; activity-log / Activity list API; training-plan / Activity references in the week view)

- [x] 4.1 Detail: replace `laps` with `segments {device, detected}` and add `plan_match`, types layered correction > plan > classified, the workout found with `match_day` for the activity's day (design D5, D7). Write tests first: Run with three laps, No FIT file, Plan match in the detail, Profile from laps, Profile from detection. Verify with the backend gates
- [x] 4.2 `PUT /api/activities/{id}/segments/{source}/{idx}` with `{"type": StepType | null}` (design D6). Write tests first: Correct a lap, Clear a correction, Unknown segment, plus an unknown type answered with a validation error. Verify with the backend gates
- [x] 4.3 `profile` on list entries and week-view activity refs, `plan_match` on fulfilling refs, without decoding streams (design D7). Write tests first: Profile in the list, Profile and match in the week view, Unplanned activity has no match. Verify with the backend gates

## 5. Detail screen (spec: activity-analysis / Laps card on the detail screen, Segment type chips, Plan match on the detail screen, Lap boundaries on the combined chart)

- [x] 5.1 `api.ts`: segment and plan match types, `setSegmentType()`; the laps card from `LapsTable.svelte`: always shown, `Segmented` Device/Detected only with both sources, `WorkoutProfile` of the shown source, type and zone columns, plan match in the heading (design D10). Write tests first: Laps shown, Single lap still shown, No laps shows detected, Switch to detected, Lap row highlight, Zones and laps apart, Match shown, No match. Verify with the frontend gates
- [x] 5.2 Type chips opening `OptionPicker` with the six types and Auto, saving through `setSegmentType()` and redrawing the profile; corrected chips marked (design D10). Write tests first: Chips of an interval run, Correct a type, Back to auto. Verify with the frontend gates
- [x] 5.3 `ActivityChart` `marks` prop: vertical lines at segment starts on the time and distance axes, fed by the laps card's chosen source (design D10). Write tests first: Lines at laps, Lines follow the toggle, One segment, no line. Verify with the frontend gates
- [x] 5.4 Hovering a laps card row shades that segment's span on `ActivityChart` (time and distance axis), cleared on leave; the card passes the hovered span next to `starts`. Write tests first: Hovered lap shaded on the chart. Verify with the frontend gates

## 6. Profiles on tiles (spec: planner / Activity tiles in the week, Plan match on the week tile; activity-log / Activity tiles; dashboard / Last activity card)

- [x] 6.1 `ActivityTile`: small `WorkoutProfile` on the right, left of the track thumbnail, used by the Activities list and Last activity (design D10). Write tests first: Tile of a run and Tile without track (activity-log), Track thumbnail and No track (dashboard). Verify with the frontend gates
- [x] 6.2 `WeekActivityTile`: small profile and the match after the check icon, `~` when approximate. Write tests first: Week tile profile, Paired score, Approximate score, No score. Verify with the frontend gates

## 7. Dashboard (spec: dashboard / Calendar day dots, Calendar day links, Week totals by sport)

- [x] 7.1 `MonthCalendar`: no sport icon, every non-empty day links to `/planner?week=<monday>` (design D10). Update the existing calendar tests. Write tests first: Done and planned days, Fulfilled plan shows once, Single entry shows only its dot, Skipped workout, Single activity day, Day with plans, Empty day. Verify with the frontend gates
- [x] 7.2 Extract `ui/Totals.svelte` from the `WeekHeader` totals line and use it in the Dashboard week card's totals and group rows with aligned columns (design D10). Write tests first: Set like the Planner header; existing Week totals by sport tests keep passing, as do the week-header tests. Verify with the frontend gates

## 8. Integration check

- [x] 8.1 Run the app on a copy of the real database: the upgrade fills segments in the background; check an easy run (one steady segment), an interval session with laps (types right, Device/Detected toggle, lap lines), today's Zwift workout (plan match next to the tick), a strength session (one other segment) and the Dashboard calendar link. Record what the detection got wrong as `DETECT_VERSION` tuning notes in design.md. `manual`: reported in the task's verify step. Verify by running all quality gates once more
