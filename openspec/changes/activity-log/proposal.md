# Proposal

## Why

`intervals-sync` fills the database with years of activities, streams and wellness, but the Activities screen is still a placeholder, so none of it is visible. Subjective feedback (RPE, feel, comment) has nowhere to go, and training-load-dashboard needs RPE for sRPE on non-GPS sports. Orienteering arrives as `Run`/`TrailRun` and cannot be told apart by the type mapping, so it needs a per-activity sport override (planned in the intervals-sync design, D11).

## What Changes

- Activities list: newest first, loads more on scroll, filter by sport, a marker on activities without feedback.
- Activity detail: summary values, a map of the GPS track (MapLibre over OpenFreeMap dark vector tiles), stream charts (uPlot) whose hover cursor is synchronized with a position marker on the map.
- Post-activity feedback: RPE 1-10, feel 1-5 (1 = very poor, 5 = very good) and a free-text comment, stored locally. When the user has not entered a value, the value intervals.icu holds for that activity (`icu_rpe`, `feel`) is shown as the starting value. Nothing is written to intervals.icu.
- Per-activity sport override: the user can set the sport of one activity (e.g. orienteering for a `Run`), which takes precedence over the type mapping and can be cleared again.
- Read API for activities (list, detail, streams) and write API for feedback and the sport override.
- User-entered data (feedback, override) survives re-import, edits at the source and rebuild from raw. It is removed only together with its activity.
- New frontend dependencies `maplibre-gl` and `uplot` (both chosen in the bootstrap design, D4).

Out of scope: editing activity summaries, manual activities, sport-mapping UI, writing feedback back to intervals.icu, weekly totals and date-range search, laps/intervals, training load (change `training-load-dashboard`), self-hosted tiles.

## Capabilities

### New Capabilities
- `activity-log`: browsing activities: the list with sport filter, the detail view with summary, map and synchronized stream charts, and the activity read API.
- `activity-feedback`: subjective post-activity feedback (RPE, feel, comment): validation, storage, starting values from the source, and its persistence rules.

### Modified Capabilities
- `training-data`: an activity's sport is resolved through the mapping unless the user set a per-activity override; a mapping change no longer applies to overridden activities. The source's own RPE and feel values become part of the normalized activity record.

## Impact

- Backend: new migration (user-data table for feedback and override; source RPE/feel columns on `activity`), `app/domain/training.py` (effective sport, normalizer reads `icu_rpe`/`feel`), new `app/domain/feedback.py`, new router `app/api/activities.py`, `app/sync/store.py` rebuild unchanged in behavior.
- Frontend: `src/routes/activities/+page.svelte` (list), new `src/routes/activities/[id]/+page.svelte` (detail), map and chart components, `src/lib/api.ts` (activity client), `src/lib/locale.ts` (duration and local-time formatting).
- Dependencies: `maplibre-gl`, `uplot` (npm). The browser fetches map tiles from `tiles.openfreemap.org`; activity data never leaves the server.
- No change to the sync protocol or intervals.icu requests.
