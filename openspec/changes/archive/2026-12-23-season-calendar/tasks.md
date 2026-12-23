# Tasks

## 1. Season data and pure rules (spec: season-plan / Season events, Week plans, Season year API (weeks), Season summary (rules), Plan completion)

- [x] 1.1 Migration `0017_season_plan` with the `SeasonEvent` and `WeekPlan` ORM models (design D1). Bump the head revision in the migration tests and add both tables to `db/README.md` as user data. Write tests first: the tables exist after upgrade and are dropped on downgrade. Verify with the backend gates
- [x] 1.2 `domain/season.py`: `iso_weeks(year)`, `next_race`, `next_a_race`, `upcoming`, `completion` (design D2, D4). Write unit tests first: 53-week year, Year starting on 4 January, Next races, Race today, No races ahead, Completion of four weeks, Nothing planned, and an event ending today still counted as next race. Verify with the backend gates

## 2. Season API (spec: season-plan / Season events, Edit and delete events, Week plans, Season year API, Season summary)

- [x] 2.1 `app/api/season.py`: event create, update, delete and the `from`/`to` list, with the Pydantic validation from design D1. Write tests first: Create a race, Priority only for races, Invalid range rejected, Move a trip, Unknown event, and an event untouched by a sync run. Verify with the backend gates
- [x] 2.2 `PUT /api/season/weeks/{monday}` upsert with clear-to-delete (design D2). Write tests first: Save a week plan, Clear a week plan, Not a Monday, and a past week editable. Verify with the backend gates
- [x] 2.3 `GET /api/season/{year}?today=`: weeks, plans, done totals, planned load, end-of-week CTL and overlapping events (design D2). Write tests first: 53-week year, Year starting on 4 January, Done values only up to now, Event across the year boundary, Past week stats (API values), and hidden activities not counted. Verify with the backend gates
- [x] 2.4 `GET /api/season/summary?today=` (design D4). Write tests first: Next races, Fitness change (API values), Completion of four weeks (with planned workouts and activities), and upcoming events in the next 28 days including an ongoing one. Verify with the backend gates

## 3. Frontend foundation (spec: season-plan / Event colors in the calendar (rank))

- [x] 3.1 `api.ts` types and clients for season, events, week plans and summary. Event color tokens in `tokens.css` with contrast checks in `tokens.test.ts`, day number on each fill at least 4.5:1 (design D3). Verify with the frontend gates
- [x] 3.2 `lib/season.ts`: `topEvent` rank, `eventsOn(day)`, hours ⇄ seconds for target, the ISO year of a date (design D3, D5). Write unit tests first: Race over a trip, Two races on one day, ties by start then id. Verify with the frontend gates

## 4. Year calendar and events (spec: season-plan / Year calendar, Event colors in the calendar, Editing events in the calendar, Editing week plans in the calendar, Year calendar on a phone)

- [x] 4.1 `lib/EventDialog.svelte` on `Dialog`: type and priority `Segmented`, name, range picker, note, and the two-step Delete (design D5). Write tests first: Create on one day (dialog side), priority shown only for races, Edit and delete (dialog side), and Escape closes without saving. Verify with the frontend gates
- [x] 4.2 `lib/SeasonCalendar.svelte`: rows, day cells with colors, today and current week marks, done stats, note column with event names, and drag or click selection (design D5). Write tests first: Opens on the current year (53 rows, marks), Past week stats, Race over a trip (cells and note column), Create by dragging, Create on one day, Edit and delete. Verify with the frontend gates
- [x] 4.3 Inline editing of focus, target (hours) and note, and the week number click (design D5). Write tests first: Edit the focus, Cancel an edit, Open a week, target entered as 1.5 h saved as 5400 s. Verify with the frontend gates
- [x] 4.4 Phone layout below 768 px with two-line rows and `touch-action: pan-y` on cells (design D5, Risks). Phone calendar is `manual`. Verify by opening the Planner at 390 px in the dev stack: week number and seven cells on one line, the rest below, no horizontal scroll, and a vertical swipe on the cells scrolls the page

## 5. Planner integration and summary (spec: season-plan / Season summary, Year calendar (year in URL); planner / Planner sections, Events in the week view, Planner on a phone)

- [x] 5.1 `lib/SeasonSummary.svelte` on `Card` (design D4, D5). Write tests first: Next races, Race today, No races ahead (link opens the event dialog), Fitness change, Nothing planned (no completion row). Verify with the frontend gates
- [x] 5.2 Planner page: season section after the week view, `?year=` with previous/next year, summary beside (sticky) or above the calendar, the sticky week header scoped to the week section, and reloads after saves (design D5). Write tests first: Change the year, Desktop sections (order in the DOM and the summary column class), Phone sections (order). Desktop sections at 1280 px and Header leaves with the week are `manual`, checked in the dev stack. Verify with the frontend gates
- [x] 5.3 Event chips in the day headers from `GET /season/events?from&to`, opening `EventDialog` (design D6). Write tests first: Race chip, Open an event from a chip. Verify with the frontend gates

## 6. Integration check

- [x] 6.1 Full gates from CLAUDE.md, plus `grep -rn "spec: season-plan\|spec: planner" backend/tests frontend/src` covering every scenario of this change's specs except the `manual` ones in 4.4 and 5.2. Then a manual run in the dev stack: enter the spreadsheet's June-September 2027 trips and races, week focuses and notes, check the colors against the screenshot's intent, the summary values and the chips in the week view. Update the README feature line to mention the season calendar
