# Design

## Context

See proposal.md - Why. The engine opens every transaction with a deferred `BEGIN`. Two places also keep a transaction open while they wait for intervals.icu: `SyncService._fetch_details` and `push` in `api/plan.py`. `push` reads, creates the event and only then writes, so a lock error there loses the event ID and the next push would create the event twice.

## Goals / Non-Goals

**Goals:** no lost write during a sync; one source for a day's check-in in Planner and MCP; notifications without any setup on the server.

**Non-Goals:** editing past check-ins; other notifications; waiting for late data; a time per device; a correlation computed by the app.

## Decisions

### D1. Write transactions take the lock at the start
`on_begin` emits `BEGIN IMMEDIATE` by default, so a second writer waits in SQLite's busy handler; the timeout goes from 5 to 30 s. Reads opt out through an execution option on the engine (`read_only=True`): a plain `BEGIN` plus `PRAGMA query_only=ON`, reset when the next transaction on that connection starts. WAL lets them run beside a writer.

- Read-only: `GET` requests (`get_session` looks at the method), the read tools of MCP, the sync status and the read blocks of the sync service.
- The default is the safe side: a read nobody marked only waits, and a write marked as a read fails in every test instead of rarely in production.

Alternative: retry on "locked". Rejected: a whole request would have to be repeatable.

### D2. No network inside a transaction
- `_fetch_details`: download first, then one transaction that loads the activity again and stores. If it is gone, nothing is stored.
- `push`: per operation read and build the body, close; send; then a write transaction stores event ID, `pushed_revision` and `pushed_date` **as they were sent**, so an edit in between leaves the week not pushed. If the workout was deleted in between, a row without an event would leave the new event orphaned, so the push deletes that event again. A process-wide lock lets one push run at a time, so overlapping ones neither create an event twice nor delete a new workout that reuses an ID.

`GET /weather` keeps its read transaction during the forecast request; readers block nobody.

### D3. Check-ins per day
`GET /check-ins?from&to` uses the existing `check_ins()` and the range rule of the wellness series (366 days, else 422). `PlanDay` gains `check_in: CheckInOut | None`, loaded once for the whole range in `weeks()`. MCP's `Day` passes it on.

### D4. Chart on Health
A new `CheckInChart.svelte` on the helpers of `chart-style.ts` and `chart-scales.ts`: four lines, y fixed from 1 to 5, missing days are gaps. Raw answers are drawn, as given in the form: 5 means "full" for energy and "severe" for soreness.

- Whole numbers overlap, so each line is shifted by a constant of at most 0.1; the legend shows the true answer.
- Over 31 days the lines are 7-day averages (`rolling7`), unshifted, and the legend says so.
- Colors `--chart-3` energy, `--chart-1` soreness, `--chart-5` stress, `--chart-4` mood.

The card is full width below Sleep. Under the chart: notes newest first, date and text, five of them and then "Show all".

### D5. Circles in the Planner
`CheckInDots.svelte`: a button with four circles of 1 rem, always in the order energy, soreness, stress, mood, with the answer as a digit in `--bg` on the fill. An unanswered question is an outline without a digit, so that the position keeps its meaning. A day without a check-in shows nothing.

The fill shows how good the answer is, in `--rating-1` to `--rating-5`: energy and mood as answered, soreness and stress reversed (`6 - n`). So soreness 5 is red with a 5, and red is always bad. Alternative: color by the digit alone. Rejected: severe soreness would look like full energy.

Pressing opens `ui/Popover` with the four names, answers and the note; it is also where the phone explains the order. Place: next to the date in the active week, under it when the column is too narrow, and next to the date in compact days from 1100 px (the fixed height stays); below 1100 px at the right end of the tile line, wrapping under it when there is no room.

### D6. MCP
`get_health_history(start, end)`, read-only, at most 366 days: one row per day that has wellness or a check-in, with HRV, resting heart rate, sleep time and score, and the four answers and the note. It joins the wellness series and `check_ins()`. Its description repeats the direction of the scales. The instructions name it for questions about how the athlete felt. Season weeks (focus, load) come from `get_season`; Claude joins them by date.

### D7. Sending
```
minute tick --> due? --> build the text --> for each device not served today
                                               |-- 2xx      --> last_sent = today
                                               |-- 404, 410 --> delete the device
                                               `-- other    --> try again next minute, up to 1 h
```
- `notify.py`: one daemon thread like `SyncWorker`, independent of it, waking every minute with the app's local clock (`TZ`). `domain/notifications.py` holds the pure parts: `due(now, time, last_sent)` and `message(...)`.
- Due from the set time for one hour, so a restart at that minute loses nothing, and a server off all morning sends nothing at noon.
- Saving a time that has passed today, or adding a device after it, marks today as served. A later time sends today only if today was not served. A device added after today's send waits until tomorrow, so that turning it off and on never gives a second message.
- An empty message marks nothing: if the data arrives within that hour, it is sent then. This is the only waiting.
- `integrations/web_push.py`: `http-ece` encrypts (`aes128gcm`, RFC 8291), `pyjwt` signs the VAPID token (ES256), `httpx` posts with `TTL` 4 h. Alternative: `pywebpush`. Rejected: it adds `requests` and `aiohttp` for the same few lines.
- The VAPID `sub` is a fixed neutral address, never the user's. Logs hold the push host and the status, never the endpoint, the keys or the text.

### D8. Content
- Readiness only when today's wellness day has sleep or HRV. `get_readiness` falls back to the day before, which would present old data as this morning's.
- Workouts of today with status `planned`: name and minutes, one per line. Done and skipped ones are left out.
- Title "Readiness 78, Ready", body the workouts. Without readiness the title is "Today's training". Without both: no message.

### D9. Storage, migration `0025`
`push_settings` (one row: time, default 07:00, the VAPID private key, generated on first use, and `last_sent`, the last day anything was sent) and `push_device` (endpoint as key, `p256dh`, `auth`, `last_sent`). The key is in the database so that there is nothing to configure and a backup keeps the devices working. "On" means that this device has a row; there is no second switch.

API: `GET` and `PUT /notifications` (time, public key), `PUT /notifications/device`, `POST /notifications/device/remove` and `/test` with the endpoint in the body. Endpoints must be `https`.

### D10. Browser side
`sw.js` gets `push` (always shows a notification: Safari withdraws the permission otherwise) and `notificationclick` (focus an open window and go to `/today`, else open it). The card asks for permission only in the press on the switch, as Safari requires. When it opens and the browser has a subscription, it sends it again: that restores a device the server has lost.

Card states: off, on, blocked in the system settings, and not supported, which on an iPhone in the browser says to add the app to the Home Screen first.

## Risks / Trade-offs

- [A nested session on one thread waits for itself] -> the suite runs with a short busy timeout, so it fails at once; every `Session(` in `app` is checked in group 1.
- [Import of a year holds the write lock for seconds] -> below the 30 s timeout; the save is slow, not lost.
- [The set time comes before the watch has synced] -> the hour of D7 covers a message with nothing in it; with a workout planned it goes out without readiness. Choose a later time.
- [Apple changes or drops a subscription] -> 410 removes it; the switch shows off at the next opening of Settings.
- [Health text on the lock screen] -> asked for by the user; iOS can hide previews.

## Migration Plan

Back up, deploy; `0025` only adds two tables. Rollback: the former image with the backup. Notifications stay off until turned on.
