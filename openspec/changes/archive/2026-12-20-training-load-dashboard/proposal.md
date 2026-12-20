# Proposal

## Why

The app now holds years of activities, wellness and feedback, but the Dashboard is still a placeholder. Nothing shows how much the athlete trains, how fit or fatigued they are, or how recovery markers move. Activities without heart rate or power (padel, strength, mobility) carry no training load in intervals.icu, so fitness and fatigue there undercount exactly the sports the athlete logs RPE for. The weekly planner (next change) also needs a load and form figure to plan against.

## What Changes

- Per-activity training load: use the load intervals.icu calculated (from power, pace or heart rate) when it has one. When it does not, derive a session-RPE load from the effective RPE (user value, else source value) and the moving time. Each activity reports its load and the method behind it (`power`, `pace`, `hr`, `source`, `rpe` or `none`).
- Store the intervals.icu load and the method it used as normalized activity data, filled on import and backfilled from the stored raw payloads by a migration.
- Fitness (CTL), fatigue (ATL) and form (TSB) computed by train-buddy as exponentially weighted averages of daily load (42 and 7 days), from the first day of history. Computed on request, never stored, so feedback, sport overrides and new syncs show up at once.
- Read API for the Dashboard: daily load, CTL, ATL, TSB and wellness (HRV, resting heart rate, sleep) for a date range, plus weekly totals (time and load per sport, weeks starting on Monday).
- Dashboard screen: current fitness, fatigue and form; a fitness/fatigue/form chart with a range choice (6 weeks, 3 months, 1 year); wellness trend charts over the same range; the last 8 weeks' time and load per sport.
- Activity list and detail show the activity's load and its method.

Out of scope: own power/HR load calculation, athlete threshold history (FTP, LTHR) and the `athlete_threshold` table from the roadmap (dropped: intervals.icu already computes load from its thresholds); seeding CTL/ATL from intervals.icu values; manual load overrides; load targets, ramp-rate warnings and planning (change `weekly-planner`); MCP access (change `mcp-server`).

## Capabilities

### New Capabilities
- `training-load`: per-activity training load and its method, the daily fitness/fatigue/form series, weekly totals per sport, and the read API that serves them.
- `dashboard`: the Dashboard screen with current form, the fitness chart, wellness trends and weekly totals.

### Modified Capabilities
- `training-data`: activities additionally keep the training load intervals.icu calculated and the method it used.
- `activity-log`: the activity list and detail (API and screens) additionally show each activity's training load and method.

## Impact

- Backend: new pure module `app/domain/load.py`, new router `app/api/load.py`, `activity_from_payload` extended, migration `0007` (two columns on `activity` plus backfill from `raw_json`), `app/api/activities.py` response models extended.
- Frontend: Dashboard route replaces the placeholder (uPlot charts, already a dependency), activity list and detail show load; `src/lib/api.ts` gains the load types.
- No new dependencies, no new external calls, no change to sync.
