# Tasks

"Backend gates" and "frontend gates" are the commands in CLAUDE.md. Tests are written first and name their scenario (`spec: ...`).

## 1. MCP endpoint and first read tools (spec: mcp-server / MCP endpoint, Local requests only, Today on the server, Read weeks, Read zones, Readable tool errors; service-operations / Single-process serving)

- [x] 1.1 Add the `mcp` dependency and `app/mcp/server.py` with `create_mcp`, the error mapping and the clock. Register its `/mcp` route and session manager in `main.py` (design D1, D2, D6). Tests over HTTP: Connect and list tools, Path without a trailing slash, MCP path is not a frontend route, Foreign host, Foreign origin, and two apps created in one process. Verify with the backend gates
- [x] 1.2 `get_weeks` with the compact week model (design D3). Tests: Today's workout, Not a Monday, Shortly after midnight (today of the week view), and no profile segments in the answer. Verify with the backend gates
- [x] 1.3 `get_zones`. Tests: Ride zones, pace given as speed and as min:s, unknown sport as a tool error. Verify with the backend gates
- [x] 1.4 README section "Connect Claude" with `claude mcp add --transport http --scope user train-buddy http://localhost:8420/mcp` and the advice to allow only read tools for good. manual: run the command against the dev backend and ask Claude Code "what is planned for today?" (UC-4)

## 2. Remaining read tools (spec: mcp-server / Training context, Read the season, Read activities, Tool hints, Working guidance)

- [x] 2.1 `get_season`, with `_planned_by_week` also returning planned time (design D3). Tests: Weeks before a race, 53 weeks, and the season summary unchanged. Verify with the backend gates
- [x] 2.2 `list_activities` and `get_activity`. Tests: Yesterday's activity with feedback, Hidden activity, Compare with the plan, range over 366 days refused, no streams or track in the answer. Verify with the backend gates
- [x] 2.3 `get_training_context`, still without goals and notes. Tests: Context for planning (focus and race), Empty app, Sync not configured, Shortly after midnight, and an answer below 40 kB on a seeded database. Verify with the backend gates
- [x] 2.4 Instructions and hints for all tools (design D3, D7). Tests: Instructions delivered (one assertion per rule), Read-only marks. Verify with the backend gates

## 3. Write and push tools (spec: mcp-server / Change workouts as one batch, Preview of workout changes, Plan the season's weeks, Save an event, Save feedback, Push on request, Readable tool errors)

- [x] 3.1 `change_workouts` with preview by rollback (design D4). Tests: Plan a week, Rearrange a week, One invalid change, Change in the past, Preview by default, Preview then save, Workout without load, Unknown workout, an update keeping fields not given, and both weeks returned for a move between weeks. Verify with the backend gates
- [x] 3.2 `set_season_weeks` (design D5). Tests: Phases before a race, Target time kept, Unknown focus, clearing a field, not a Monday saves nothing. Verify with the backend gates
- [x] 3.3 `save_event` and `save_feedback` (design D5). Tests: Race mentioned in the chat, a partial event update, Comment added, and a source RPE not stored as the user's. Verify with the backend gates
- [x] 3.4 Split `push` out of `push_week` and add the tool (design D2). Tests: Push after saving, Saving does not push, Push without credentials, no key in any tool error; the existing plan-push tests pass unchanged. Verify with the backend gates

## 4. Athlete notes (spec: athlete-notes; settings / Settings layout; mcp-server / Save goals and notes)

- [x] 4.1 Migration `0019` with `athlete_notes` and `goal` and their ORM models (design D8). Update the head revision in the migration tests and list both tables as user data in `app/db/README.md`. Tests: the tables exist after an upgrade from `0018` with data kept. Verify with the backend gates
- [x] 4.2 `GET` and `PUT /api/athlete-notes`, the `save_athlete_notes` tool, and notes in the training context. Tests: Save and read, Never saved, Too long, Note from the chat. Verify with the backend gates
- [x] 4.3 `lib/on-return.ts` (design D12). Tests: one call per return when both events fire, none while hidden, none after unsubscribing. Verify with the frontend gates
- [x] 4.4 `NotesCard.svelte` and the Settings column wrappers (design D11). Tests: Edit the notes, Nothing to save, Empty notes, Save fails, Notes unavailable, Changed by Claude, Unsaved text kept, Settings loading (placeholder), and the card order. manual: Desktop columns at 1280 px and Phone column at 390 px. Verify with the frontend gates

## 5. Goals backend (spec: goals / Goal records, Edit and delete goals, Current values, Goal progress, Goal list; mcp-server / Save goals and notes)

- [x] 5.1 `domain/goals.py`: `progress` and `order` (design D8). Tests: Part of the way, Below the start, Target reached, start equal to target, target below start, missing values, Order. Verify with the backend gates
- [x] 5.2 `app/api/goals.py` (design D8). Tests: Create an FTP goal, Goal without a number, Invalid goal rejected, Mark as achieved, Type is fixed, Linked event deleted, Unknown goal, unknown event, Weekly time, Unknown FTP. Verify with the backend gates
- [x] 5.3 `save_goal` tool and active goals in the training context. Tests: Goal from the chat, a partial goal update, Context for planning (goal part). Verify with the backend gates

## 6. Goals UI (spec: goals / Goals card, Finished goals, Goal dialog, Goals refresh on return; dashboard / Dashboard widget layout)

- [x] 6.1 `api.ts` types and clients, and `lib/goals.ts` with value formatting, `m:ss` parsing and time left. Tests: Pace goal, Enter a pace, Invalid pace, "12 weeks left", under two weeks in days, today, Deadline passed. Verify with the frontend gates
- [x] 6.2 `GoalDialog.svelte` (design D10). Tests: Add an FTP goal, Enter a pace, Invalid pace, Delete a goal, fields per type, type fixed in editing, name prefilled until edited, deadline removed, Escape saves nothing. Verify with the frontend gates
- [x] 6.3 `GoalsCard.svelte` on the Dashboard with its placeholder (design D9). Tests: Goal with progress (text and progressbar value), a goal without progress has no bar, Deadline passed, No goals, Goals unavailable, Show finished goals, Goal added by Claude, an open dialog kept on return. Verify with the frontend gates
- [x] 6.4 manual: check the card and dialog in the dev stack at 360, 390, 768 and 1280 px: Goals below the columns, Phone viewport, no horizontal scroll, dialog pickers not clipped, keyboard only, reduced motion, and spacing, type sizes and controls matching the week card and the event dialog. Fix what differs, then run the frontend gates

## 7. Planner refresh (spec: planner / Planner refresh on return)

- [x] 7.1 Refresh the Planner on return, held back by dialogs and drags (design D12). Tests: Week planned by Claude (weeks replaced, active week kept), Dialog open, a drag in progress, Refresh fails. manual: scroll position kept in the browser. Verify with the frontend gates

## 8. Integration check

- [x] 8.1 Run all gates from CLAUDE.md and `grep -rn "spec: mcp-server\|spec: goals\|spec: athlete-notes\|spec: planner / Planner refresh\|spec: settings / Settings layout\|spec: dashboard / Dashboard widget layout\|spec: service-operations / Single-process" backend/tests frontend/src`. Every scenario of this change has a test or is listed as manual
- [ ] 8.2 manual, with Claude Code on a copy of the data directory and no intervals.icu credentials: UC-1 plan next week without Friday, padel on Tuesday evening, club map training on Sunday; UC-2 adapt after a hard day; UC-3 phases for an A race in 3 months; UC-4 today's workout with advice; UC-5 Tuesday cancelled and disc golf on Thursday. For each: Claude reads the context first, previews, waits for agreement, saves, and the open Planner shows the result on return. Correct tool descriptions or instructions where Claude goes wrong, then rerun the backend gates
- [x] 8.3 Update the README feature list with the MCP server, goals and athlete notes
