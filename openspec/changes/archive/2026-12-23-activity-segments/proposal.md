# Proposal

## Why

Planned workouts have a clear profile chart, but done activities have none: device laps are a bare table shown only with more than one lap, nothing says what each lap was, and nothing tells how closely a done workout followed its plan. Giving every activity typed segments (from its device laps or detected from its streams) lets the same profile describe plan and execution alike and makes a plan match score possible.

## What Changes

- New step and segment type `steady` (continuous work without structure), available in the step builder, colored by zone in the profile like `interval`, pushed to intervals.icu with the cue "Steady" and no `intensity=` part.
- New derived data: per activity, typed segments from its device laps (`device`) and segments detected from its streams by our own algorithm (`detected`), each with type, start, duration, intensity (IF) and lap averages. Recomputed when streams, laps, thresholds or the algorithm version change.
- One classifier types both sources (warm up, interval, steady, rest, cool down, other); when the activity fulfils a planned workout whose expanded step count equals the lap count, device laps take the planned step types.
- The user can correct the type of any segment; corrections are user data that survive recomputation.
- The detail screen always shows the laps card: a Device / Detected toggle when both exist (Device by default), a type chip per row (click to correct), the existing columns, and the activity profile above the table.
- The combined stream chart marks lap boundaries of the shown source with vertical lines.
- A small activity profile on activity tiles: Activities list, Dashboard last activity (left of the track) and Planner week tiles.
- A plan match percentage for an activity that fulfils a planned workout with steps, next to the tick on its Planner tile and on the detail screen; `~` marks an approximate match. Workout status (`done` / `modified`) is unchanged.
- Dashboard calendar: dots only, no sport icon; every day with entries opens the Planner on its week as the active week. **BREAKING** (UI): a single-activity day no longer opens the activity.
- Dashboard week card: totals line and sport group rows styled like the Planner's active week header (time, distance, load with dividers, load muted).

## Capabilities

### New Capabilities
- `activity-segments`: typed segments of an activity from device laps and from stream detection, the classifier, type corrections, recomputation as derived data, and the plan match score.

### Modified Capabilities
- `training-plan`: step type `steady` added to workout steps.
- `plan-push`: workout text cue and intensity for `steady` steps.
- `planner`: step builder and workout profile know `steady`; week activity tiles show the activity profile and the plan match next to the tick.
- `activity-analysis`: laps API and laps card replaced by segments with source toggle, type chips and profile; lap boundary lines on the combined chart.
- `activity-log`: activity tiles and list entries carry the activity profile.
- `dashboard`: calendar shows dots only and links every day to the Planner week; week card styled like the Planner week header; last activity card shows the profile.

## Impact

- Backend: `app/domain/workout_steps.py` (StepType, cue), new pure module `app/domain/segments.py` (detection, classification, match score), new derived table and migration, user-data table for type corrections, sync/rebuild hooks next to laps and track thumbnails, `app/api/activities.py` (segments in detail and list, correction endpoint), `app/api/plan.py` (profile and match in week view).
- Frontend: `WorkoutProfile`, `LapsTable` (becomes the laps card), `ActivityChart` (lap lines), `ActivityTile`, `WeekActivityTile`, `StepBuilder`/`steps.ts`, `MonthCalendar`, Dashboard week card, `api.ts` types.
- No new dependencies. No change to the intervals.icu sync requests.
