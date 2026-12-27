# Proposal

## Why

Daily use showed where the UI wastes space or reads badly: the Stats weekly table overflows its cells, the text sidebar takes width from every page, and the Dashboard spends its first screen on one large chart while showing nothing about what comes next.

## What Changes

- **Navigation**: improved icons (mainly Dashboard and Health); an icon-only sidebar drawn as a floating card, with a marker that slides between pages and Settings at the bottom; no wordmark. On a phone, a floating card with Dashboard, Planner, Activities and Menu; Menu expands the card with Stats, Health and Settings. The gear on the Dashboard goes away.
- **Form widget**: the Fitness, Fatigue and Form tiles and the chart become one smaller widget without a legend; hovering the chart changes the tiles. The chart continues 2 weeks ahead as dashed lines, computed from the plan.
- **Dashboard layout**: a compact calendar beside the form widget with event ribbons, where a whole week links to the Planner; Last activity also shows RPE and feel; a new Next workout widget; Goals in a vertical column.
- **Goals**: a `race` type with an optional finish time and a countdown instead of a progress bar; the dialog pairs Type with Target and Deadline with Event, shows units inside the field, and picking an event sets the deadline; goal rows all have one size.
- **Backdrop (Dashboard only, a trial)**: a slow gradient animation behind slightly translucent cards.
- **Weekly table**: no total Time column, "Units" in place of "Sessions", plan as done/planned only, equal zone cells wide enough for their times.
- **Training heatmap** on Stats: 12 months of days colored by moving time.
- **BREAKING** (internal API): the Stats threshold cards and `GET /api/stats/thresholds` are removed. The app is the only client.

Out of scope: other new Stats charts, the backdrop on other pages.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: navigation, responsive layout, chart legend exception, card surface.
- `dashboard`: form widget, projection, calendar, layout, Last activity, Next workout, backdrop; Settings button removed.
- `goals`: race goals, goal row and dialog layout.
- `stats`: weekly table, training heatmap; thresholds removed.
- `training-load`: moving time in the daily series.
- `activity-log`: RPE and feel in the activity list.
- `mcp-server`: race goals from the chat.

## Impact

- Backend: `api/goals.py`, `api/activities.py`, `api/load.py`, `api/stats.py`, `domain/stats.py`, field descriptions in `mcp/`. No migration (`goal.type` is a plain string) and no new dependency.
- Frontend: `routes/+layout.svelte`, `routes/+page.svelte`, `routes/stats/+page.svelte`, `FitnessChart`, `MonthCalendar`, `LastActivity`, `GoalsCard`, `GoalDialog`, `WeeklyTable`, `Icon`, `Card`, new `Nav`, `FormWidget`, `NextWorkout`, `ActivityHeatmap`; `ThresholdCards` deleted.
- Docs: `README.md`, `docs/engineering.md` (backdrop exception).
