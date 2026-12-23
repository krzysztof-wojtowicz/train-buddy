# Proposal

## Why

The Planner now plans single workouts week by week, but the season (trips, races, build and taper weeks) still lives in a spreadsheet. That keeps it apart from what training actually happened. This change brings the season onto the Planner: a year calendar below the week view for high-level planning, and a summary widget beside it. Past weeks show their training, so the screen also works as a training diary looking back.

## What Changes

- Season events stored in our database. Each has a type (race, trip, camp, illness/injury, other), a name, an inclusive date range, a priority A/B/C for races and an optional short note. Events may overlap and may be in the past or the future.
- Week plans: one optional record per ISO week with a focus (short text, e.g. "base", "taper and race"), a target training time and a note. Past weeks stay editable, so notes can be added after the fact.
- Season API for one ISO week-year (52 or 53 weeks). For each week it returns its plan and, up to the current week, its done time, distance and load, its planned load and the fitness (CTL) at week end. It also returns the year's events.
- Year calendar section below the week view, with a year switcher (URL `?year=`):
  - one row per ISO week: week number, focus, the seven day cells with day numbers colored by the day's event (race by priority, trip, camp, illness), done stats for past and current weeks, target time and note;
  - clicking a day or dragging across days creates an event, clicking a colored day edits its event, focus, target and note are edited inline in their cells, and the week number opens that week in the week view;
  - phone layout: the day cells stay on the row, and focus, stats and note wrap onto a second line.
- Summary widget next to the calendar (above it on phones):
  - next race with days to go, and the next A race when it is a different one;
  - current fitness and form with the change over 4 weeks;
  - this week planned vs done;
  - plan completion over the last 4 weeks (done load / planned load of weeks that had a plan);
  - events in the next 4 weeks.
- The week view shows the day's events as a small chip in the day header (e.g. "A · Mazury Cup").
- Out of scope: pushing races to intervals.icu (RACE_A/B/C events), structured training phases, automatic periodization or race-time prediction.

## Capabilities

### New Capabilities
- `season-plan`: season events, week plans, the season API, the year calendar, the summary widget and their editing.

### Modified Capabilities
- `planner`: the Planner page holds the season section below the week view, and day headers show event chips.

## Impact

- Backend: migration `0017_season_plan` with tables `season_event` and `week_plan`. New router `app/api/season.py` with season year, event CRUD, week plan upsert and summary endpoints. Pure helpers in `app/domain/season.py` (ISO weeks of a year, cell coloring order, completion, next race). It reuses `activity_rows`, `daily_series` and planned-workout effective loads. API and unit tests.
- Frontend: new `lib/SeasonCalendar.svelte`, `lib/SeasonSummary.svelte` and an event dialog on the shared `Dialog`. `routes/planner/+page.svelte` gets the season section and event chips. `api.ts` types, plus event colors and contrast tests in `tokens.css`.
- No new dependency.
