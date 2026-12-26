# Proposal

## Why

train-buddy holds everything a coach needs (plan, season, history, fitness, recovery), but planning is still manual work. An MCP server lets Claude read that context and plan with the user in a conversation, which is the main value the app was built for. The use cases:

1. Plan next week around the user's availability and fixed commitments (padel on Tuesday, club training on Sunday).
2. Adapt the plan when the user feels unwell or tired.
3. Spread training phases over the weeks before an A race.
4. Explain today's workout and how to execute it.
5. Rearrange the week after a sudden change.

## What Changes

- An MCP endpoint at `/mcp`, served by the existing backend process and tested locally with Claude Code.
- Read tools: training context (today, fitness, recovery, races, goals, notes, recent weeks, current and next week), weeks, season, activities, one activity, and zones.
- Write tools: a batch of workout changes with a preview, week plans for many weeks, season events, activity feedback, goals and athlete notes.
- A push tool that sends a week to intervals.icu, used only when the user asks for it.
- Approval happens in the chat: Claude previews the effect of a proposal, the user agrees, then Claude saves. The app gets no draft state.
- Athlete notes: one free text with standing facts and preferences ("max 8 h a week", "club training on Sundays"), edited in Settings or by Claude, always part of the context.
- Goals: records with a target, an optional deadline and an optional linked event. The app computes progress for FTP, threshold pace, fitness and weekly time. A Goals card on the Dashboard shows and edits them.
- The Planner, Dashboard goals and Settings notes refresh when the user returns to the window, so Claude's changes appear without a reload.

Out of scope: access from other devices, Tailscale setup and an access token (deployment change); phone access through claude.ai; a daily wellbeing check-in without an activity; draft workouts with acceptance in the UI; "on track" judgement of goals; deleting events, goals or templates through MCP.

## Capabilities

### New Capabilities
- `mcp-server`: the MCP endpoint, its read, write and push tools, the preview and approval rules, and the working guidance given to the client.
- `goals`: goal records, their progress, and the Goals card and dialog on the Dashboard.
- `athlete-notes`: the athlete's standing notes, their API and the Settings card.

### Modified Capabilities
- `dashboard`: the widget layout gains the Goals card.
- `settings`: the layout gains the Athlete notes card.
- `planner`: the week list refreshes when the user returns to the window.
- `service-operations`: the process also serves `/mcp`, which is not a frontend path.

## Impact

- Backend: new `app/mcp/` package, `app/api/goals.py`, `app/api/notes.py`, `app/domain/goals.py`; migration `0019` with tables `goal` and `athlete_notes`; endpoint registration and lifespan in `app/main.py`; the push logic in `app/api/plan.py` becomes callable without an HTTP request.
- Frontend: `GoalsCard.svelte`, `GoalDialog.svelte`, `NotesCard.svelte`, a shared refresh-on-return helper, `api.ts` types, changes to the Dashboard, Settings and Planner pages.
- New dependency: the official MCP Python SDK (`mcp` 2.x).
- README: how to connect Claude Code.
