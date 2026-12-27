# Proposal

## Why

The app shows training well but not the day: there is no single answer to "how ready am I and what do I do today". Daily use also showed rough edges: the calendar and the activity page jump while loading, some cards overflow on a phone, and pages switch abruptly.

## What Changes

- **Look and motion**: a plain background with opaque cards instead of the trial backdrop; smooth page transitions; the phone Menu button takes the icon of the open page; written design rules and a final pass so the UI looks designed, not generated.
- **Dashboard**: calendar and form widget share one height, the calendar keeps its size and content while a month loads; a redesigned Recovery card with a training readiness score and 7-day averages; a button to the new Today screen.
- **Today screen** (`/today`): readiness, today's workout, a short check-in (energy, soreness, stress, mood, illness or injury, note) and the weather. It is the future target of a morning notification.
- **Garmin**: a second, optional source through Garmin's official Personal API (`TB_GARMIN_API_KEY`): VO2 max and Garmin's own HRV range.
- **Health**: a Performance card with VO2 max and race time estimates.
- **Goals**: new row design, a scrolling card no taller than the left column, a full-width "Show finished" button and status toggle.
- **BREAKING** (internal API and MCP): new threshold pace goals are for running only; the family toggle goes away.
- **Planner**: load moves to the line of RPE and feel; a skipped workout opens a proper preview with profile and step blocks.
- **Winter sports**: ice skating and Nordic ski (skating style).
- **Activity page**: everything appears at once after the placeholders, then charts and track draw themselves; the track can be colored by pace or speed and heart rate; a quiet map credit; narrower zones, wider laps, nothing wider than a phone; a better summary.
- **Stats and Health ranges**: 7 days (default), 90 days, 1 year; volume by day for ranges up to 7 days.
- **Apple Calendar**: a calendar subscription feed with the planned workouts.
- **Settings**: cards for the Claude connection, the calendar feed and the weather place; a shorter athlete notes card.

Out of scope: push notifications (the next change), writing to iCloud, Garmin Body Battery and stress, replacing intervals.icu as the source of activities. Garmin's Training Readiness and race predictor are not in its API, so both are computed here.

## Capabilities

### New Capabilities

- `garmin-sync`: optional daily metrics from Garmin's Personal API.
- `readiness`: the daily training readiness score.
- `check-in`: the athlete's daily self-report.
- `daily-briefing`: the Today screen with the day's plan and weather.
- `calendar-feed`: planned workouts as a calendar subscription.

### Modified Capabilities

- `app-shell`: plain background, page transitions, menu icon, activity detail placeholders.
- `dashboard`: layout heights, steady calendar, Recovery card, winter group, Today button; the trial backdrop is removed.
- `goals`: run-only threshold pace, row, card and dialog layout.
- `health`: ranges, HRV range, Performance card.
- `stats`: ranges, daily volume.
- `activity-log`: reveal in one step, track colors and drawing, map credit.
- `activity-analysis`: chart drawing, column widths, phone layout.
- `planner`: line order of week tiles.
- `workout-editor`: preview of past workouts.
- `sport-catalog`: winter sports.
- `settings`: layout, Claude card.
- `athlete-notes`: card text.
- `training-data`: more values in the recovery summary.
- `mcp-server`: readiness, check-in and VO2 max in the training context.

## Impact

- Backend: new `integrations/garmin.py`, `integrations/open_meteo.py`, `domain/readiness.py`, `domain/performance.py`, routers for check-in, today, performance, places and calendar; changes in goals, stats, wellness, sync and MCP reads; migrations for winter sports, Garmin days, check-ins and the place.
- Frontend: layout, every page, new `/today` route.
- New outside services: `personal.connectapi.garmin.com` (own key) and Open-Meteo (no key; receives the coordinates of the chosen town). No new runtime dependency.
- Configuration: `TB_GARMIN_API_KEY`, in `backend/.env` for development and in the root `.env` on the server.
