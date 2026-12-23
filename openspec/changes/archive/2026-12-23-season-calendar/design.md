# Design

## Context

See proposal.md (Why). Current state that shapes the approach:
- Latest migration: `0013_structured_workouts`. User data tables (`planned_workout`, `workout_template`, `activity_annotation`) are never written by sync or rebuild.
- Load: `activity_rows(session)` (visible activities with local day, load, distance), `weekly_totals(loads, until, count)` (pure, newest first; the API caps `count` at 52) and `daily_series(day_loads, start, end)` (CTL/ATL/TSB from the first activity day) in `domain/load.py`. Effective planned loads come from `effective(...)` with the step estimate (`domain/workout_steps.py`) and thresholds per family (`api/plan.py`).
- Planner page `routes/planner/+page.svelte` (~500 lines): sticky week header below 1100 px, week grid, `WorkoutForm` on `Dialog`. Shared controls: `Card`, `Dialog`, `Button`, `Segmented`, `DateRangePicker` (range and single), `Message`, `Num`. Tokens hold sport family colors, but no event colors.
- The user's spreadsheet (screenshot in the explore session) is the model: week label "T22", focus ("Założenie"), target ("Czas", hours), Mon-Sun day numbers colored per event, note column with event names.

## Goals / Non-Goals

**Goals:**
- One request draws the whole year: weeks, plans, stats and events.
- Domain rules stay pure and unit-tested: ISO weeks of a year, cell color order, completion, next race.
- The year calendar renders 53 rows without per-row requests or heavy components.

**Non-Goals:**
- Pushing events to intervals.icu, recurring events, multi-year views.
- Editing workouts from the calendar (that is the week view's job).
- Drag-moving existing events: the user edits their dates in the dialog.

## Decisions

### D1. Schema (`0017_season_plan`)
```
season_event (id PK, type TEXT, name TEXT, start_date DATE, end_date DATE,
              priority TEXT NULL, note TEXT DEFAULT '', created_at, updated_at)
              index (start_date), index (end_date)
week_plan    (week_start DATE PK, focus TEXT DEFAULT '', target_time_s INT NULL,
              note TEXT DEFAULT '', updated_at)
```
Both are user data (`db/README.md` gets a line for each). Validation lives in Pydantic models: priority iff race, end at or after start, at most 366 days, week_start a Monday.
*Alternative:* store the race priority in `type` (`race_a`). Rejected: color and summary rules read "race" plus priority more cleanly.

### D2. Season endpoint
`GET /api/season/{year}?today=` → `{year, weeks: [...], events: [...]}`.
- `iso_weeks(year)` in `domain/season.py` (pure) returns the Mondays from `date.fromisocalendar(year, 1, 1)` through week `date(year, 12, 28).isocalendar().week`.
- Done values: `weekly_totals(loads, until=min(today, last Sunday), count=n)` called with the domain function directly, so the API cap of 52 does not apply. Weeks after the current one get `null`. CTL is `daily_series(...)` over the year's span, read at `min(sunday, today)`.
- Planned load: workouts dated in the year, grouped by week, summing effective loads (the same helper as the week view, with thresholds once per family).
- Events: `start_date <= last Sunday AND end_date >= first Monday`.

Other endpoints:
- `POST`, `PUT /api/season/events[/{id}]`, `DELETE /api/season/events/{id}`.
- `PUT /api/season/weeks/{monday}` (upsert; all empty → delete, answering 204).
- `GET /api/season/summary?today=` (D4).
The week view gets events through `GET /api/season/events?from=&to=`, so the plan week payload stays unchanged.

### D3. Cell color
The rank lives only in the frontend (`lib/season.ts`, pure, unit-tested): `topEvent(events, day)` orders race A, B, C, illness, camp, trip, other, with ties broken by the earlier start and then by id. The calendar cells and the week view chips both use it, and the backend never needs a color.
*Alternative:* the backend returns a color key per day (371 entries). Rejected: the chips need the events anyway, and the rank is presentation.

Tokens: `--event-race-a`, `--event-race-b`, `--event-race-c`, `--event-trip`, `--event-camp`, `--event-illness`, `--event-other`. They are fill colors, and the day number on them must keep 4.5:1 contrast, checked in `tokens.test.ts`. Race shades go from strongest (A) to lightest (C) in one hue, trip is green, camp orange, illness blue-grey, other `--surface-2`-like.

### D4. Summary endpoint
`GET /api/season/summary?today=` returns `{next_race, next_a_race, fitness: {ctl, tsb, ctl_change, tsb_change}, week: {planned_load, done_load}, completion_pct, upcoming: [events]}`. Pure helpers in `domain/season.py`:
- `next_race(events, today)`: the earliest start among races with `end_date >= today`.
- `next_a_race`: the same filtered by priority A, `null` if it equals `next_race`.
- `completion(weeks)`: takes the 4 completed weeks before the current one, keeps weeks with planned load above zero, computes `round(100 x done / planned)`, and returns `None` when none are kept.
- `upcoming(events, today)`: events with `start_date <= today + 27` and `end_date >= today`, ordered by start.
The frontend reloads the summary after any event, week plan or workout save.

### D5. Frontend structure
- `lib/SeasonCalendar.svelte` takes `year`, `today` and `season`, and fires `onpickweek(monday)`, `onchanged()` and `onevent(range | event)`.
  - It is a CSS grid table with one row per week and columns `wk | focus | M..S | done | target | note`.
  - Day cells are `<button>`s. A drag selection starts on `pointerdown` on a cell, extends on `pointerenter` and ends on `pointerup`, so it also works with touch. A single click is a range of one day.
  - Inline cell edit: one `editing` key (`weekStart:field`), an `<input>` with autofocus, `Enter` and `blur` save through `PUT /season/weeks`, `Escape` restores. Target is entered in hours, as `round(h x 3600)`.
- `lib/EventDialog.svelte` on `Dialog`:
  - `Segmented` for type (Race, Trip, Camp, Illness, Other) and for priority (A, B, C), shown only for races;
  - name, `DateRangePicker` (range), note;
  - Delete with the two-step confirm already used in `WorkoutForm`.
- `lib/SeasonSummary.svelte`: one `Card` with label/value rows using `Num`. From 1100 px it is `position: sticky`.
- Planner page: a season section after the week grid. The year comes from `?year=`, defaulting to the ISO year of today, next to `?week=`. Clicking a week number sets `?week=` and calls `scrollIntoView` on the week view. The sticky week header lives inside the week section's container, so it leaves with it (planner / Planner on a phone).
- Phone layout (< 768 px): each row becomes a two-line grid. Line 1 is `wk | M..S`, line 2 holds focus, done, target and note in small text. The day cells take `minmax(0, 1fr)`, so 7 x ~40 px fit in 360 px.

### D6. Day header chips
The week view loads `GET /season/events?from=monday&to=sunday` next to the plan week. A chip is a small `button` with the event color as background and `A · name` for races. It opens `EventDialog`. Saving refreshes the week, the calendar and the summary.

## Risks / Trade-offs

- [53 rows of grid cells with inline editors are heavy on a phone] → Only one editor is mounted at a time, and the cells are plain buttons. Check by eye on a phone in task 4.4.
- [Drag selection conflicts with page scroll on touch] → Day cells get `touch-action: pan-y`: a vertical swipe scrolls the page and a horizontal drag selects days within a week. Ranges across weeks on a phone go through the dialog's date-range picker.
- [Weekly CTL over the full year needs the daily series from the first activity] → `daily_series` already runs from the first activity day. Cost is one pass over at most a few thousand days.

## Migration Plan

`0017` creates the two empty tables. Rollback is the downgrade, which drops them, plus the previous build.
