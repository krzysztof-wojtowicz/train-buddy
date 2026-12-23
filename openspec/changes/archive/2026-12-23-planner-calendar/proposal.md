# Proposal

## Why

The Planner shows the same training in two separate places: a one-week view with a week picker, and below it a year calendar with events and week plans. Seeing how weeks relate to each other, and to the next trip or race, means scrolling between the two and switching weeks in a picker. One continuous list of weeks, in the spirit of the intervals.icu calendar but calmer and easier to read, replaces both.

## What Changes

- **BREAKING (UI)** The Planner becomes one vertical list of Monday-Sunday weeks. Each week is a row with a week header on the left (number, dates, totals, sport split) and its seven days on the right.
- Exactly one week is active, by default the current one, and it is kept in the URL. The active week is the full week planner it already is: drag and drop, add, form per day, push, workout dialog, plus week plan focus, target and note edited inline in its header. Every other week is compact: the same column widths, lower rows, tiles reduced to sport, time and load. Clicking a week header makes that week active. The expand and collapse are animated.
- The list opens with last week and the current week at the top. Later weeks load without limit while scrolling down. Earlier weeks load 4 at a time with a "Load earlier weeks" control, keeping the scroll position.
- Season events are shown on the weeks as ribbons over the days they cover: horizontal on desktop, a vertical edge on a phone. On desktop, clicking or dragging over the ribbon lane of a week creates an event. On a phone, tapping a day label creates one. Pressing a ribbon opens the event for editing or deletion.
- The season summary becomes a thin bar above the list.
- Below 1100 px the weeks are stacked: the week header above its days, the days in a column, one active week and the rest compact.
- **BREAKING (UI)** The year calendar, its previous and next year controls and the `?year=` URL are removed. So are the week picker on the Planner, the summary bar of the old week header and the event chips in day headers.
- **BREAKING (API)** `GET /api/season/{year}` is removed. Its only client is the year calendar.
- New `GET /api/plan/weeks?from=&count=&today=` returns several consecutive weeks in one response. Activities and the load series are computed once for the whole range. Each week also carries its ISO number, its week plan, its done distance and its done totals per sport family. `GET /api/plan/weeks/{monday}` stays, returning the same week shape.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `planner`: the week list replaces the single-week grid and its picker. The requirements now cover the active and compact week, the week header with totals and sport split, loading weeks up and down, event ribbons and adding events on desktop and phone, the summary bar and the phone layout. Drag and drop, add and push are scoped to the active week. The planner sections and the event chips are replaced.
- `season-plan`: the year calendar, its event colors, editing in it, its phone layout and the year API are removed. Editing week plans moves to the active week's header. The season summary moves to the bar above the week list. Event colors carry over to the ribbons.
- `training-plan`: the week view API gains the range endpoint and the per-week number, plan, done distance and per-family done totals.

## Impact

- Backend: `app/api/plan.py` (week computation split into a range function, new list endpoint, extended `WeekOut`) and `app/api/season.py` (year endpoint and its models removed). Tests follow both.
- Frontend: `routes/planner/+page.svelte` is rewritten around new week-row components. The active week's drag and drop and workout dialog are reused. `SeasonCalendar.svelte` and its tests are deleted, `SeasonSummary.svelte` is reshaped into the bar, and `EventDialog.svelte` is reused. `WeekPicker` is no longer used on the Planner but stays for the Dashboard. `api.ts` gains `listPlanWeeks` and loses `getSeason`.
- No migration and no new dependency. The event color tokens are reused.
- README feature line for the Planner.
