# Proposal

## Why

When an activity fulfils a planned workout, the detail screen shows a single "Plan match n%" number. To learn from a session, the athlete needs to see where the score came from: which interval was short, which one was too easy, and how the session as a whole compared with what was planned.

## What Changes

- The laps card gains a **Plan** view, chosen on opening when the activity fulfils a workout with steps. It shows:
  - the planned profile above the done profile, on one time axis;
  - when steps and segments pair one to one, a table with each planned step (type, length, target) next to what was done (duration, average heart rate, power or pace) and a per-step score in a status color;
  - a totals row: planned duration and load against done moving time and load.
- When the counts differ (an approximate match), the Plan view shows the two profiles and the totals with a short note, and no step table, as agreed: no guessing of pairs.
- The detail API returns the plan comparison: workout name, planned totals, the expanded planned steps with their target text, the paired source and the per-step scores.
- The plan match computation exposes the score of each pair it already computes.

## Capabilities

### New Capabilities

### Modified Capabilities
- `activity-analysis`: plan comparison in the detail API, a Plan option in the laps card, and the Plan view.
- `activity-segments`: per-step scores of a paired plan match.

## Impact

- Backend: `domain/segments.py` (`match` returns pair scores), `domain/workout_steps.py` (step labels reused from `workout_text`), `api/segments.py` and `api/activities.py` (`plan` in `ActivityDetail`).
- Frontend: `lib/api.ts` types, `lib/LapsTable.svelte` (Plan option and view), `lib/ui/WorkoutProfile.svelte` reused for both profiles.
- No migration: everything is computed from stored workouts, estimates and segments.
