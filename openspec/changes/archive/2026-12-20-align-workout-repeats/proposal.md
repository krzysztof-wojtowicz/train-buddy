# Proposal

## Why

The real push in `weekly-planner` task 6.2 showed that intervals.icu treats a repeat header such as `3x` only when it starts a block (first line or after a blank line). Inside a block it is ignored and the steps run once, on intervals.icu and on the watch. train-buddy's estimate counted such a header anyway, so it showed 2280 s where intervals.icu planned 1560 s, and the user had no hint that the repeat would be lost.

## What Changes

- The estimate counts a repeat header only when it starts a block, matching intervals.icu.
- The estimate reports the repeat headers it ignored.
- The workout form warns about each ignored repeat header and says to put a blank line before it.

Out of scope: other differences between the estimate and intervals.icu's own load (e.g. zone intensities); rewriting the user's text automatically.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `training-plan`: repeat headers count only at the start of a block, and the estimate lists ignored headers.
- `planner`: the workout form warns about ignored repeat headers.

## Impact

- Backend: `app/domain/workout_text.py` (`estimate`, `Estimate` gains `ignored_repeats`); the estimate field in plan API responses gains that list.
- Frontend: `Estimate` type in `src/lib/api.ts`, warning line in `src/lib/WorkoutForm.svelte`.
- No migration, no new dependency. Stored workouts are re-estimated on read, so existing plans show the corrected figures at once.
