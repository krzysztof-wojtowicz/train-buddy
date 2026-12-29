# Proposal

## Why

Check-ins are stored but can only be seen on the day itself, so neither the athlete nor Claude can relate them to sleep and training. The morning screen has to be opened by hand. And saving anything while a sync runs can fail with "database is locked" (reproduced: a transaction that reads and then writes fails at once when another one has written in between).

## What Changes

- Health gets a Check-in card: one chart with energy, soreness, stress and mood, and a short list of the notes.
- Every day in the Planner with a check-in shows four small circles with the answers, colored from bad to good; pressing them shows the names and the note.
- Claude gets the check-in of each day in the weeks it reads, and a new read tool with check-ins, HRV, resting heart rate and sleep per day for up to a year.
- A daily push notification with readiness and today's planned workouts opens Today. Settings gets a card to turn it on or off per device, to set the time and to send a test.
- Data of last night that has not arrived is left out of the notification; with nothing to say, none is sent.
- Writes wait for each other instead of failing, and no write waits for an answer from intervals.icu.

## Capabilities

### New Capabilities

- `notifications`: the morning notification, its content, time, devices and settings card

### Modified Capabilities

- `check-in`: reading a range of days
- `health`: the Check-in card and its place in the layout
- `planner`: check-in circles on the days
- `mcp-server`: check-ins in weeks, a health history tool
- `settings`: place of the Notifications card
- `data-store`: concurrent writes
- `plan-push`: edits made while a push runs

## Impact

- Backend: `db/engine.py`, `api/deps.py`, `api/check_in.py`, `api/plan.py`, `sync/service.py`, `mcp/server.py`, `mcp/read.py`, `main.py`; new `domain/notifications.py`, `api/notifications.py`, `integrations/web_push.py`, `notify.py`; migration `0025`.
- Frontend: `routes/health/+page.svelte`, `lib/WeekRow.svelte`, `routes/settings/+page.svelte`, `lib/api.ts`, `static/sw.js`; new chart, circles and Notifications card.
- Dependencies: `http-ece` new; `cryptography` and `pyjwt`, already installed through `mcp`, become direct.
- External: the server calls the push service of the browser maker (Apple for an iPhone). The content is encrypted for the device, so that service cannot read it.
- On an iPhone it works only for the app installed on the Home Screen, over HTTPS.
