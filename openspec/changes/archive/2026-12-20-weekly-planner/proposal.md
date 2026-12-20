# Proposal

## Why

train-buddy shows what was trained and how fit the athlete is, but there is no way to plan the coming week. Planned workouts are still built in intervals.icu by hand, and nothing compares the plan with what was actually done. Load and form figures from `training-load-dashboard` now exist, so a plan can be judged by the form it leads to. This is roadmap change 5.

## What Changes

- Planned workouts stored locally: day, sport, name, and a description in intervals.icu workout text syntax (e.g. `- 10m Z2`), plus optional manual duration and load.
- Duration and load estimated from the workout text for simple time-based steps (durations, `%` or zone targets, `Nx` repeats). A manual value overrides the estimate.
- Week view API (Monday to Sunday) with each day's planned workouts, the activities done, a status per planned workout (`planned`, `done`, `modified`, `skipped`), unplanned activities, planned vs done time and load, and projected fitness, fatigue and form for the rest of the week.
- Matching computed on read: an activity on the same local day and in the same sport family fulfils a planned workout; nothing is stored, so new syncs, overrides and edits show up at once.
- Explicit "Push week": one-way push of the week's planned workouts to intervals.icu as WORKOUT events (indoor sports flagged indoor), from where intervals.icu sends them on to Garmin or Zwift. Pushing creates, updates and deletes only events train-buddy created. Edits after a push mark the week as not pushed.
- Planner screen: week grid with navigation to previous and next weeks, add/edit form, drag-and-drop between days on desktop and a date field everywhere, the week totals and projected form, and the Push action.

Out of scope: weekly load targets and ramp-rate warnings; reading or importing events created in intervals.icu; two-way sync; plan templates, copying weeks or periodization; parsing distance-based steps, ramps or pace targets into an estimate; multi-week projection beyond the viewed week; MCP tools to create plans (change `mcp-server`).

## Capabilities

### New Capabilities
- `training-plan`: planned workouts, their duration and load estimate from workout text, matching against activities with a status, and the week view API with planned vs done totals and projected form.
- `plan-push`: one-way push of a week's planned workouts to intervals.icu events and the week's push state.
- `planner`: the Planner screen.

### Modified Capabilities
None. The shell's Planner route stops being a placeholder, which the existing app-shell requirement already allows.

## Impact

- Backend: new table `planned_workout` (migration `0008`); pure modules `app/domain/workout_text.py` (estimate) and `app/domain/plan.py` (matching, status, week totals, projection reusing `app/domain/load.py`); router `app/api/plan.py`; the intervals.icu client gains write requests (POST, PUT, DELETE on events) sharing its rate limit and retry logic.
- Frontend: `src/routes/planner/+page.svelte` replaces the placeholder; plan types and calls in `src/lib/api.ts`. Native HTML drag-and-drop, no new dependency.
- First outgoing writes to intervals.icu: they use the existing API key and must keep it out of logs.
