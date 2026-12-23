# Design

## Context

See proposal.md (Why). Current state that shapes the approach:
- `app/api/plan.py`: `POST /plan/workouts` and `PUT /plan/workouts/{id}` take a `WorkoutIn` body only. `GET /plan/weeks/{monday}?today=` already takes the client's date. `_ref(ActivityRow)` builds `ActivityRef` (id, name, sport, start, offset, moving time, load, load method).
- `activity_rows` in `app/api/load.py` already selects `distance_m`, `source_rpe` and `ActivityAnnotation.rpe` and resolves the effective RPE inline. `source_feel` is stored on `Activity` on the 1-5 scale, so effective feel is `annotation.feel ?? source_feel`, as in `effective_feedback`.
- Frontend: `routes/planner/+page.svelte` uses bare `<button>`s and its own `.card`. `lib/WorkoutForm.svelte` has its own `<dialog>` with a native date input and `<select>`. `.card` is styled locally in six files. `WeekPicker` hard-codes `count` weeks back and disables next on `current`. `DateRangePicker` picks a range with a two-click flow and has no minimum date. `SportPicker` already supports sport-only choice (`families = false`). `FeelFace` and the RPE color scale live in the activity detail screen and `lib/ui`.

## Goals / Non-Goals

**Goals:**
- One card surface and one dialog for the whole app, so `structured-workouts` and `season-calendar` reuse them.
- The server enforces the forward-only rule. The UI only hides what the server would reject.
- No migration, no new dependency.

**Non-Goals:**
- Moving Activities or Settings onto `Card` beyond `ActivityTile` (they have no other card surfaces today).
- Touch drag and drop on phones. Moving stays through the dialog, as today.
- Any change to push, matching, status or projection rules.

## Decisions

### D1. Forward-only rule in the API
`create_workout` and `update_workout` take a required `today: date` query parameter, like `get_week`. A pure helper `check_forward(stored: date | None, new: date, today: date) -> str | None` in `domain/plan.py` returns the error text:
- `new < today` → "Date is in the past"
- `stored is not None and stored < today` → "Past workouts cannot be edited"

The route raises 422 with that detail. Delete takes no date and stays unconditional.
*Alternative:* the server clock. Rejected because "today" must be the browser's local date, the same one the week view uses. The server runs in UTC, so the two disagree around midnight.

### D2. Activity references with distance, RPE and feel
`ActivityRow` gains `rpe: int | None` and `feel: int | None` (effective values). `activity_rows` also selects `Activity.source_feel` and `ActivityAnnotation.feel`. `ActivityRef` gains `distance_m: float | None`, `rpe: int | None` and `feel: int | None`, filled by `_ref`. Other users of `ActivityRow` (weekly totals, daily load) ignore the new fields.
*Alternative:* the frontend calls the activities list for the week. Rejected: a second request and a second matching step for data the week endpoint already has.

### D3. `Card` and `Dialog` in `lib/ui`
- `Card.svelte`: props `href?`, `dashed?`, `muted?` and rest attributes. It renders `<a class="card">` with `href` (hover state on) and `<section class="card">` otherwise. Styles use `--surface`, `--border`, `--radius-lg` and `--space-3` padding. A `compact` prop sets padding to `--space-2` for day tiles. Every existing local `.card` rule is deleted. Layout rules specific to a card (grid areas, heights) stay with the caller on a wrapper or through `class`.
- `Dialog.svelte`: props `title`, `open` (bindable), `onclose`, snippets `children` and `actions`. It uses native `<dialog>` with `showModal()`, which traps focus and handles Escape natively. The happy-dom fallback is the existing `setAttribute('open')`. On close it refocuses the element that was active when it opened. The footer is a flex row with `justify-content: flex-end`, so the primary action, rendered last, is rightmost.
*Alternative:* a global `.card` class in `tokens.css`. Rejected: the decision was a component, and `href` vs `section` plus the dashed and muted states are cleaner as props.

### D4. Planner layout
```
<header class="bar">  (position: sticky; top: 0 below 1100 px)
  h1 Planner | WeekPicker(future) | summary: planned . done . end-of-week | chip + Push
<div class="week">    grid-template-columns: repeat(7, minmax(0,1fr)) from 1100 px, 1fr below
  <section day> header (weekday date, TSB) + tiles + ghost "+ Add" (today and later)
```
Breakpoint 1100 px: at seven columns a tile needs about 130 px for its metrics. Below it each day is a full-width block (agenda). Today's day block uses `--primary` for its border, so there is no separate badge.

### D5. Tiles
- **Activity tile**: `ui/WeekActivityTile.svelte` on `Card href compact`. Top row: sport dot and icon plus name, ellipsised. Below: `Num` values for time and distance, then load, RPE colored with the detail screen's scale, and `FeelFace` at a small size. Missing values are not rendered. An optional `planned` prop adds a muted "Planned: <name>" line.
- **Planned tile**: `Card dashed compact` with a button inside, so it is keyboard-reachable. It shows the sport icon, name, effective duration and load, and a status chip. `muted` is set for `skipped`. `draggable` only when `date >= today`.
- The RPE color function (`effort` in `routes/activities/[id]/+page.svelte`) moves to `lib/ui/effort.ts`, so the detail screen and the planner share it.
- `ActivityTile` (Activities list, Dashboard) keeps its own layout but renders its root through `Card href`.

### D6. Week picker for the future
`WeekPicker` gets props `after = 0` (weeks after `current` in the list) and `limit = true`. The planner passes `count = 5, after = 8, limit = false`, so the arrows are unbounded and the list runs from -4 to +8. `weekLabel` gains a "Next week" label. The Dashboard keeps its defaults, so its specs are unchanged.

### D7. Single date picker
`DateRangePicker` gets `single` and `min` props. With `single`, one click sets `from = to = d` and closes, and the trigger label shows that date. With `min`, days before it are rendered disabled and skipped by the keyboard. The workout dialog binds `from` to the workout date. A separate `DatePicker` component is not worth it: the month grid, placement and keyboard logic would be duplicated.

### D8. Workout dialog modes
`WorkoutForm` takes `today` and derives `readonly = workout && workout.date < today`.
- **Edit mode**: `DateRangePicker single min={today}`, `SportPicker` (sports only), name, description with the estimate and warnings as today, duration and load. Footer: Delete (danger, left), Cancel, Save (primary).
- **Read-only mode**: values as text (date, sport with icon, name, description in mono, effective duration and load). Footer: Delete and Close.
- **Delete confirmation**: the first press turns the button into "Confirm delete". The second press deletes. Closing the dialog resets it, matching the two-step confirm on the activity detail screen.
- The planner passes `today` to `createWorkout` and `updateWorkout` (`api.ts` adds `?today=`). A 422 from the forward-only rule is shown as a dialog error.

### D9. Drag and drop guard
`ondragover` calls `preventDefault()` only on days `>= today`. Past days are therefore not drop targets and the browser shows "not allowed". `drop` also re-checks the date, and the server rejects a past date anyway (D1).

## Risks / Trade-offs

- [The client's "today" is trusted, so a wrong device clock lets a past date through] → Acceptable for a single-user app. The rule protects the diary from mistakes, not from abuse.
- [Making `today` required on create and update is a breaking API change for any other client] → The frontend is the only client. The scenario "Current date missing" documents it.
- [`Card` refactor touches Dashboard layout (level columns, tile heights)] → Dashboard page tests stay green, and task 2.x checks the Dashboard visually at 390 px and desktop.
- [Sticky header covers content on short phones] → Keep the header to two rows below 1100 px: picker plus Push, then the summary in small text.

## Migration Plan

No data migration. Deploy as usual. Rollback is the previous build, because the API change only adds a required parameter and new fields.
