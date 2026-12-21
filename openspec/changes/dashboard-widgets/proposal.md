# Proposal

## Why

The Dashboard answers "how is my form" well, but not "what did I just do" or "what is coming". The sparse wellness charts take half the page while the planner and the last session are a click away. The week card also omits distance, which is the figure most runners and riders look at first.

## What Changes

- **BREAKING (UI)**: The HRV, resting heart rate and sleep cards leave the Dashboard. `MetricCard`, `WellnessChart`, `metrics.ts` and the wellness fields of `GET /api/load/daily` stay in the code for a later Health page.
- Below the form tiles and the fitness chart the Dashboard gets two columns from 768 px: a left column with a new Last activity card above the week card, and a right column with a new month Calendar. Below 768 px they stack in one column: Last activity, week, Calendar.
- New Last activity card: the newest activity's name, sport color, date, moving time, distance and load. The whole card links to the activity.
- New Calendar card: the current month, Monday first, with previous and next month arrows. Each day shows sport-colored dots: filled for activities done, outlined for workouts still planned, muted outline for skipped ones. Today is highlighted. A day with one activity and nothing else links to that activity; any other day with entries links to the planner on its week.
- The week card shows distance per sport and in total, next to time and load. Sports without distance show a dash.
- The weekly totals API reports distance per week and per sport.
- The week card groups sports as All run, All ride, Orienteering, Padel, Disc golf and Other, and picks from about one month back. The calendar has a Today button and a fixed 6-week grid. Last activity shows a GPS track thumbnail and the sport icon.
- The sport catalog splits rides into Road, MTB and Gravel and adds Yoga. Every sport gets an icon.
- New Recovery card: HRV status against a 60-day baseline, resting heart rate against normal, and last night's sleep, served by a new recovery summary API.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `dashboard`: wellness cards removed, new Last activity and Calendar cards, two-column widget layout, week distance, range toggle and animation now apply to the fitness chart only.
- `training-load`: the weekly totals API adds distance.
- `sport-catalog`: new ride kinds and yoga, with "Road ride" as the name of `ride`, and their default mappings.
- `training-data`: a recovery summary API.

## Impact

- Frontend: `src/routes/+page.svelte`, new `src/lib/LastActivity.svelte` and `src/lib/MonthCalendar.svelte`, `src/lib/locale.ts` (month helpers, distance format), `src/lib/api.ts` types, and their tests. Wellness components stay unused.
- Backend: `app/domain/load.py` (`weekly_totals`) and `app/api/load.py` (`ActivityRow`, `WeekOut`, `SportOut`) gain distance. Tests in the existing load suites.
- API: `GET /api/load/weeks` gains `distance_m` fields (additive). The Calendar reuses `GET /api/plan/weeks/{monday}` once per shown week, and Last activity reuses `GET /api/activities?limit=1`, so there are no new endpoints.
