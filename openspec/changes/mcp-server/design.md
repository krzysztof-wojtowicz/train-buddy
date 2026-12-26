# Design

## Context

See proposal.md for motivation. What shapes the approach:
- The plan, season, activity, load and wellness routes in `app/api/` are plain functions taking `(body, today, session)`. They hold the validation and raise `HTTPException`. Only `push_week` needs the `Request` (engine and intervals.icu client).
- `weeks(session, first, count, today)` in `api/plan.py` returns weeks with matching, estimates and projected form, with no count limit of its own (the route caps it at 12). Its payload carries profile segments, which are useless to a model and large.
- `today` comes from the browser in the REST API. An MCP client has no such clock.
- `main.py` ends with a catch-all `GET /{path:path}` for the frontend, and builds a new app per `create_app` call (tests rely on it).
- The focus list lives only in the frontend (`FOCUS` in `lib/season.ts`); the backend stores free text.
- Head migration: `0018_activity_segments`.

## Goals / Non-Goals

**Goals:**
- One set of rules: a tool can never do what the API would refuse.
- Few, task-shaped tools with compact answers, so one planning conversation needs few calls.
- UI additions built only from shared controls and tokens, so they look native.

**Non-Goals:**
- Coaching logic in the backend. The app gives facts and validation; the model decides.
- Proving that the user agreed. The server cannot know it (see Risks).

## Decisions

### D1. Official SDK, mounted in the existing process
`mcp` 2.x, `MCPServer`, built by `create_mcp(...)` inside `create_app`, one per app. A session manager can run only once per instance and an app can be started more than once, so each `lifespan` startup builds a fresh one (`mcp.streamable_http_app(...)`) and wraps its `yield` in `async with mcp.session_manager.run()`: a sub-application's own lifespan never runs.

Options: `stateless_http=True`, so `--reload` does not break a connected client, and `json_response=True`, so the gzip middleware meets no event stream.

Routing: add one plain `/mcp` route (`McpEndpoint`, which hands the request to the current session manager) to the FastAPI router after `/api` and before the frontend catch-all. Do not use `app.mount("/mcp", ...)`: a mount matches only `/mcp/`, so `POST /mcp` would hit the GET catch-all and get 405. Do not use `app.mount("/", ...)`: it would swallow the frontend.

*Alternatives:* a separate stdio process (second process on the same database, useless from other devices later); generating tools from OpenAPI (about 40 endpoint-shaped tools, large payloads, no batch or preview).

### D2. Tools call the route functions
```
app/mcp/server.py   create_mcp(state, clock): instructions, tool registration, error mapping
app/mcp/read.py     compact read models and the functions building them
app/mcp/write.py    batch changes, season weeks, partial updates
```
Each tool opens `Session(engine)` with a transaction and calls the existing functions. One wrapper maps `HTTPException` to `ToolError(detail)` and lets anything else through, which the SDK logs and reports without details. Tools are plain `def`: the SDK runs them in a worker thread, so SQLite and the push do not block the event loop.

The engine and the intervals.icu client exist only after startup, so tools read them from `app.state` at call time.

`push_week` is split: `push(engine, client, monday) -> PushOut` holds the logic, the route and the tool call it.

*Alternative:* a service layer under both. Rejected for now: the route functions already are that layer, and moving them is churn without a behavior change.

### D3. Tool set

| Tool | Hints | Input | Answer |
|---|---|---|---|
| `get_training_context` | read | none | spec: Training context |
| `get_weeks` | read | `start`, `count` 1-12 | full weeks |
| `get_season` | read | `start`, `count` 1-53 | short weeks, events |
| `list_activities` | read | `start`, `end`, `sport_key?` | rows with feedback |
| `get_activity` | read | `activity_id` | detail |
| `get_zones` | read | `sport_key` | thresholds, zones |
| `change_workouts` | write, destructive | `changes`, `save=false` | touched weeks, `saved`, `without_load` |
| `set_season_weeks` | write | `weeks` | saved weeks |
| `save_event` | write | `event_id` (null to create), fields | event |
| `save_feedback` | write | `activity_id`, fields | feedback |
| `save_goal` | write | `goal_id` (null to create), fields | goal with progress |
| `save_athlete_notes` | write, destructive | `text` | notes |
| `push_week` | write, destructive, open world | `week_start` | push state, failures |

Every tool sets all its hints explicitly, `open_world_hint=False` included, because the protocol's defaults assume the worst case. Read models use units in field names (`time_s`, `distance_m`, `power_w`), drop profile segments, tracks and streams, and name pace as `min:s` per km or 100 m next to the speed. Field descriptions explain steps, zones and the lap length, since the model sees only the schema.

`get_season` uses `weekly_totals` and `_planned_by_week`, not `weeks()`, so 53 weeks stay cheap. `_planned_by_week` is extended to return planned time as well.

### D4. Batch changes and preview
`changes` is a discriminated union on `action`: `add` (a `WorkoutIn`), `update` (`id` plus optional fields), `delete` (`id`). For an update, the stored values are overlaid with the fields the client set (`model_fields_set`) and validated as a `WorkoutIn`.

All changes run in one transaction in the given order through `create_workout`, `update_workout` and `delete_workout`. Then `weeks()` is computed for each touched Monday (old and new week of a move). With `save=false` the transaction is rolled back after the answer is built, so preview and save share every line of code. In a preview, added workouts have `id: null`, because a rolled back ID means nothing. A failing change is reported as `Change 2 (update 14): Unknown sport: xyz`.

`save` defaults to false so a careless call shows a preview instead of changing the plan.

*Alternatives:* draft rows in the database (rejected by the user: approval is in the chat); a preview token that a save must present (guards against drift that a single user does not have).

### D5. Partial updates
`save_event`, `save_feedback`, `save_goal` and `set_season_weeks` overlay the given fields on the stored values, then call the existing full-replace function. For feedback the base is the user's own annotation, not the effective value, so an intervals.icu RPE is not turned into a user entry.

`set_season_weeks` takes focus as a `Literal` of the seven values. The REST API keeps accepting free text, so older stored values still work.

### D6. Today
`create_app` takes `clock: Callable[[], datetime]`, by default the server's local time (`datetime.now().astimezone()`), and passes it to `create_mcp`. Each tool call reads it once. On the Mac this is the user's zone. The container runs in UTC, so the deployment change must set its time zone.

### D7. Guidance
The server `instructions` hold the workflow rules (spec: Working guidance), short enough to be read every time, plus how a step is written for unstructured sports (for example padel: one `steady` step of 90 min at heart-rate zone 3). They say nothing about training theory, which the model knows. Answer language: the user's.

### D8. Goals
```
goal (id PK, type, name, family NULL, start_value REAL NULL, target_value REAL NULL,
      deadline DATE NULL, event_id FK season_event ON DELETE SET NULL,
      status DEFAULT 'active', created_at, updated_at)
athlete_notes (id PK = 1, text, updated_at)
```
Values are stored in SI like everything else: W, m/s, CTL points, seconds. `domain/goals.py` holds the ORM models and pure `progress(start, target, current)` and `order(goals)`.

`GET /api/goals?today=` returns `{current: {ftp, run_pace, swim_pace, fitness, weekly_time_s}, goals: [...]}`. Current values are computed once per request, and the dialog needs them before a goal exists. They come from `thresholds()`, `daily_series()` and `weekly_totals()`. `POST`, `PUT /api/goals/{id}` (type and family must match the stored ones) and `DELETE` complete it. Creation stores the current value as `start_value`.

A clamped share with a signed denominator also handles a target below the start (less weekly time).

*Alternative:* deriving the start from history at read time. Rejected: thresholds change retroactively when activities are edited, and the bar would jump.

### D9. Goals card
```
+------------------------------------------------------------------+
| Goals                                               [ Add goal ] |
|  FTP 280                  265 / 280 W |  Sub-20 5 km  4:02 / 3:50 /km |
|  1 Jun 2027 · 12 weeks left           |  15 May · 10 weeks left       |
|  [==========------------]             |  [=====-----------------]     |
|  Show finished (3)                                               |
+------------------------------------------------------------------+
```
- `GoalsCard.svelte` on `Card`, header in the style of the week card's head row, `Button` secondary for "Add goal" (the Dashboard has no other text action, and a filled coral button would outweigh the figures).
- A goal is a full-width `button` in the row with `--surface-2` on hover and the shared focus ring. Numbers use `Num`; deadline and event line is `--muted`, `--text-sm`; "Overdue" uses `--warning`.
- The bar repeats the week card's load bar: 8 px, `--radius-sm`, track `--surface-2`, fill `--accent`, `--success` at 100%. `role="progressbar"` with a text value. Width changes animate only without reduced motion.
- Two columns from 768 px, one below. Placeholders: two goal-shaped `Skeleton` rows.
- "Show finished (n)" is a ghost `Button` with `aria-expanded`.

It goes below both columns because the left column must stay level with the calendar (dashboard: Level widget columns).

### D10. Goal dialog
`GoalDialog.svelte` on `Dialog`, following `EventDialog`: same form grid, footer order (Delete, Cancel, Save), two-press delete, and error `Message`.
- Type: `OptionPicker`. Five labels do not fit a `Segmented` at 360 px. In editing it is plain text.
- Family (pace only): `Segmented` Run / Swim. Status (editing only): `Segmented` Active / Achieved / Dropped.
- Target: one input with its unit as suffix and "Now 264 W" beside it. FTP and fitness are numeric, weekly time is hours in 0.5 steps, pace is `m:ss` parsed to m/s. The field's error sits under it and is linked with `aria-describedby`.
- Name is prefilled from type and target ("FTP 280") until the user edits it.
- Deadline: `DateRangePicker` in single mode. It hides its Clear button there, so an "×" ghost button next to it removes the deadline.
- Linked event: `OptionPicker` with None and events from today on, plus the stored one.

### D11. Notes card
`NotesCard.svelte` on `Card` in Settings: shared `textarea` (8 rows, vertical resize), muted helper line, character count shown from 3600 on, `Button` primary "Save", disabled when clean or saving. Confirmation is the muted text "Saved" in a `role="status"` region next to the button, removed at the next edit.

Settings' grid becomes two column wrappers (Sync and Notes; Thresholds), so a tall Thresholds card leaves no gap under Sync.

### D12. Refresh on return
`lib/on-return.ts`: `onReturn(fn)` subscribes to `visibilitychange` (visible) and window `focus`, merges both events of one return into one call, and returns an unsubscribe function. A terminal beside the browser triggers only `focus`, a tab switch mostly `visibilitychange`, so both are needed.
- Planner: calls the existing `refresh(weeks[0].week_start)`, which replaces weeks in place. With a dialog, a drag or the save of a drop active it sets a flag, and the refresh runs when that ends. A read asked before a write (drop, form save, push, focus or target) is discarded and the loaded weeks are read again.
- Goals card and Notes card: reload their own data; Notes only when clean.

*Alternative:* server-sent events. Live updates matter only when both windows are watched at once, and they add a channel to keep alive.

## Risks / Trade-offs

- [The model saves without the user's agreement] → Preview by default, instructions, and write hints, so Claude Code asks before each write unless the user allows the tool for good. README advises allowing only the read tools.
- [A deleted, never-pushed workout cannot be restored] → The preview shows the week without it first. Undo can follow if it proves necessary.
- [Large answers fill the model's context] → Compact models; a test caps the context answer at 40 kB for a typical seeded database.
- [Notes edited in Settings and by Claude at once] → The last save wins; an unsaved text is never overwritten in the browser.
- [`weeks()` scans all activities per call] → As in the Planner today; a batch touching several weeks repeats it. Acceptable at this data size.
- [No authentication on `/mcp`] → Same exposure as `/api`: loopback only. The SDK also refuses foreign hosts and origins, so `/mcp` stays closed through `tailscale serve` until the deployment change allows its host and adds a token.
- [SDK 2.x is new] → Only registration, hints, errors and the ASGI app are used, all in `app/mcp/server.py`.

## Migration Plan

Migration `0019` only adds two tables. Rollback: check out the previous version; the extra tables are ignored by the older code, but its schema check may refuse a newer revision, so restore the backup taken before the upgrade.
