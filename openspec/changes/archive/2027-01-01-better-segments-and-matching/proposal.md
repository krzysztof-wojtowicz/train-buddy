# Proposal

## Why

Runs are split into segments by grade-adjusted pace, which changes with every hill, turn and street crossing. Sports without a power meter use heart rate as a share of LTHR, where easy effort already lands in zone 3. On the user's 34 recorded runs the typical run has 12 detected segments and 41% of its time is called an interval, also on easy runs. Matching picks the earliest activity for a planned workout without a duration, lets a one-minute recording take a workout, and cannot be corrected. Both matter more once years of planned workouts are imported (`training-diary-import`).

## What Changes

- Segment intensity and zone come from heart rate and the athlete's own heart-rate zones for every sport. Rides with a power meter keep power.
- A lap of a run that is clearly faster or slower than its neighbours is typed by that, because heart rate lags behind short intervals.
- Detection from heart rate ignores changes shorter than two minutes and joins neighbouring easy parts, so an easy run is one segment.
- The plan match compares a step with the same measure it was planned in: heart rate, pace or power.
- A planned workout without a duration takes the longest activity, and recordings under five minutes are used only when nothing else fits.
- The user can choose in an activity's edit mode which planned workout of the day it fulfils, or that it fulfils none.
- Segments of stored activities are recomputed at the next start. Corrections of laps stay; corrections of detected segments are dropped where their boundaries move. Loads and form do not change.

Simulated on the user's recordings: a run has typically 3-4 detected segments instead of 12 and 10% interval time instead of 41%; padel 0% instead of 31%; rides without power 10% instead of 87%.

Out of scope: finding short intervals in a recording without laps, different heart-rate zones for past years, matching across days.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `activity-segments`: intensity source, detection, classification of run laps, measure of the plan match.
- `training-plan`: matching rules, a link chosen by the user, intensity of planned heart-rate steps in the profile.
- `activity-log`: planned workout picker in edit mode.

## Impact

- Backend: `domain/segments.py`, `domain/workout_steps.py`, `domain/plan.py`, segment storage, activity and plan API, migration `0028`.
- Frontend: edit mode of the activity detail.
- The first start after the upgrade recomputes all segments once.
