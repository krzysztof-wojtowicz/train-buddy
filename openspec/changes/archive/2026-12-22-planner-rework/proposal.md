# Proposal

## Why

The Planner is still first-pass scaffolding: bare buttons, a text-only summary, a native date input and sport `<select>`, and activity data reduced to a text link. It does not match the Dashboard and Activities screens and does not work as a training diary. This change makes the Planner the first piece of a training-management screen. It shows a clear week of tiles, planning only forward, and reuses the shared design system. Structured workouts (`structured-workouts`) and the season calendar (`season-calendar`) follow as separate changes on top of it.

## What Changes

- New shared components in `lib/ui/`: `Card` (the one card surface, replacing six local `.card` styles) and `Dialog` (modal with title, body and action footer, Escape and focus handling). The Planner, the Dashboard cards and the workout form use them.
- Planner header: title, a week picker without a future limit (shared `WeekPicker`, new option), a summary bar with planned and done time and load and the projected end-of-week fitness, fatigue and form, and Push with the push state as a chip next to it.
- Week view fills the page width: seven day columns from 1100 px, an agenda of stacked days with a sticky header below that. Each day header shows the date and a small, muted form (TSB) value marked when projected. Today is highlighted.
- Day tiles:
  - An activity tile shows sport color and icon, name, duration, distance, load, RPE (colored n/10) and feel (face), and links to the activity.
  - A planned tile is outlined with a dashed border and shows sport, name, effective duration and load, and status. It opens the workout dialog.
  - A done workout and its activity are one tile: the activity tile with a "planned" mark naming the workout.
- **BREAKING** Planning only forward: workouts cannot be created on a past date, moved to one, or edited when their date is past. Past workouts open read-only, and the user can still delete them. The API checks this against the client's current date. Add buttons and drop targets exist only from today on.
- Workout dialog built from shared controls: single-date picker limited to today and later, sport picker grouped by family, name, the existing description field with estimate and repeat warnings, and optional duration and load. Delete asks for confirmation.
- Plan week API: activity references carry distance, RPE and feel.
- Out of scope: separate note and step builder (`structured-workouts`), year calendar, events, week notes and the summary widget (`season-calendar`).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `planner`: header and summary bar, full-width week view with the agenda layout, activity and planned tiles, merged done tile, forward-only add/move/edit with past delete, dialog with shared pickers, delete confirmation, phone layout.
- `training-plan`: forward-only rule for create, update and move, delete always allowed, and distance, RPE and feel on activity references in the week view.
- `app-shell`: shared card surface and shared dialog.

## Impact

- Backend: `app/api/plan.py`. The create and update endpoints take `today` and reject past dates. `ActivityRef` gains `distance_m`, `rpe` and `feel` from `ActivityRow` and the effective feedback. API tests follow.
- Frontend: `routes/planner/+page.svelte` rewritten, `lib/WorkoutForm.svelte` moved onto `Dialog` and the shared pickers, new `lib/ui/Card.svelte`, `lib/ui/Dialog.svelte` and a compact plan-day tile. `WeekPicker` gets an option for future weeks. `DateRangePicker` gets a single-date mode with a minimum date. Dashboard, `MetricCard`, `Recovery`, `MonthCalendar` and `ActivityTile` use `Card`. `api.ts` types follow.
- No migration, no new dependency, no change to push behaviour.
