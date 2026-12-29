# Tasks

Each group is one implementer run on the model named in its heading. Read only the design decisions and spec requirements it names. Groups 1 and 2 run in order; after group 2, group 5 can run beside 3 and 4. Never use the user's `data/`, and never send a real push from a test.

## 1. Database locks (implementer: opus, reviewer: opus) (D1, D2)

- [x] 1.1 Failing test first: a read-then-write transaction with another write in between. Then `BEGIN IMMEDIATE` by default, read-only sessions, 30 s timeout, short in tests; every `Session(` in `backend/app` marked or left as a write on purpose. Tests: data-store / Concurrent writes wait / Save during a sync, Read during a write; a write in a read-only session fails. Verify with BE gates
- [x] 1.2 `_fetch_details` downloads before its transaction. Test: data-store / Concurrent writes wait / Slow download, with a client that saves a check-in during the download; the activity deleted meanwhile. Verify with the sync tests
- [x] 1.3 `push` sends outside a transaction. Tests: plan-push / Edits during a push (both), existing push tests unchanged. Verify with BE gates

## 2. Check-ins in the API and MCP (implementer: sonnet, reviewer: sonnet) (D3, D6)

- [x] 2.1 `GET /check-ins`, `check_in` on `PlanDay`, one query per range. Tests: check-in / Check-in history (all). Verify with BE gates
- [x] 2.2 `check_in` on MCP days, tool `get_health_history`, instructions, tool list in `README.md`. Tests: mcp-server / Read health history (all), Read weeks / Check-in on a day, Tool hints. Verify with the MCP tests

## 3. Check-in card on Health (implementer: sonnet, reviewer: sonnet) (D4)

- [x] 3.1 `CheckInChart.svelte` and the card with loading, failure and range change. Tests: health / Check-in card (all), Health layout. Verify with FE gates
- [x] 3.2 Notes list. Tests: health / Check-in notes (both). Verify with FE gates

## 4. Circles in the Planner (implementer: sonnet, reviewer: sonnet) (D5)

- [x] 4.1 `CheckInDots.svelte` with popover, in the active and compact weeks; the comment of `--text-2xs` updated if it is used. Tests: planner / Check-in on a day (all but the layout scenario). Verify with FE gates
- [x] 4.2 Layout at 360, 402, 874 and 1512 px in WebKit and Chromium. Scenarios: planner / Check-in on a day / Compact week on a desktop; Week list on a phone. Verify: measured results are listed here
  - Measured 2026-12-29, throwaway database, WebKit 27.2 and Chromium: no page error, no horizontal scrolling, circles 16 px and inside their day; a press opens the answers and the note without activating the week.
  - 360 and 402 px: compact day one line (34 px, as without a check-in) with up to one tile; with two tiles the circles wrap below them (62 px). 874 px: beside them, 34 px.
  - 1512 px (also 1280, 1440): compact days 92 px with and without a check-in, circles beside the date, nothing overlaps (3 activities with +1 included). In the active week the column is too narrow for both, so the circles sit under the date and Form.
  - 1100, 1180, 1279 and 1280 px, days with a check-in, +N included: circles, date, +N and tile loads all visible, nothing overlaps, 92 px. Below 1280 px such days have tighter padding and smaller tile text, and +N sits under the tiles. Days without a check-in measure as before group 4 (their three-digit loads are already cut below about 1200 px, unchanged).

## 5. Notifications in the backend (implementer: opus, reviewer: opus) (D7, D8, D9)

- [x] 5.1 Migration `0025`, `domain/notifications.py` test first: `due` (set time, one hour, midnight, time changed) and `message`. Tests: notifications / Notification content (all). Verify with their test files
- [x] 5.2 `integrations/web_push.py`; `http-ece`, `cryptography`, `pyjwt` in `pyproject.toml` and the lock file. Contract test with a stubbed transport: the body decrypts with the device's key, the token verifies with the public key, 404 and 410 differ from other errors. Tests: notifications / Private notifications (both). Verify with BE gates
- [x] 5.3 `api/notifications.py`, the thread and its start and stop in `main.py`. Tests with an injected clock and no sleeps: notifications / Morning notification (all), Lost devices, Notifications card / Change the time, Send a test. Verify with BE gates

## 6. Notifications in the app (implementer: sonnet, reviewer: opus) (D10)

- [x] 6.1 `push` and `notificationclick` in `static/sw.js`. Tests in `pwa.test.ts`: notifications / Opening the notification (both); a push without data still shows a notification. Verify with FE gates
- [x] 6.2 Notifications card, layout of Settings, "check-ins" in the text of the Claude card. Tests: notifications / Notifications card (all); settings / Settings layout, Connection cards. Verify with FE gates
- [x] 6.3 `README.md`: section Notifications (HTTPS, Home Screen, `TZ`, what leaves the server). Verify: every step is true for `compose.yaml`

## 7. Final check (implementer: sonnet, reviewer: sonnet)

- [x] 7.1 All gates of CLAUDE.md, `docker build`, and `openspec validate check-in-history-and-morning-push --strict`. Verify: all pass after the last edit
  - 2026-12-29: backend format, lint, mypy (64 files) clean, 1196 tests passed; frontend check and lint clean, 1414 tests passed; `docker build` and `openspec validate --strict` pass.
- [x] 7.2 On a throwaway database upgraded from `0024`, with check-ins over a year: Health, Planner, Settings and Today at 402x874, 874x402 and 1512x982 in WebKit and Chromium: no page error, no horizontal scrolling; at 402 px the long command on the Claude card scrolls inside its box. Verify: the results are listed here
  - Measured 2026-12-29, database made at `0024` and upgraded to `0025` by the server's start, 325 check-ins, WebKit and Chromium, at 402x874, 874x402, 1512x982 and also 390x844 and 1280x800: no page or console error, no failed request, no horizontal scrolling on Health (7 days, 1 year, all notes), Planner, Settings and Today.
  - health / Health layout: one column of six cards below 1024 px; at 1280 and 1512 HRV and Resting HR, Sleep, Check-in, Steps and Floors in four rows. 1 year says "7-day averages"; 5 notes, "Show all" gives 123.
  - planner / Week list on a phone: at 1280 and 1512 the seven days are side by side right of the header; at 874x402 (also 390 and 402) a compact day without tiles is 34 px (one 24 px line and padding), and so is the day with the one workout (tile 24 px).
  - settings: at 1280 Sync and Athlete notes side by side, both 308 px high, Thresholds below across both. At 402 the command is 705 px in a 292 px box, scrolls to its end, has no scrollbar, and the page does not scroll.
  - At 390: Settings stacks Sync, Athlete notes, Thresholds, Athlete, Weather, Notifications, Calendar, Claude; each Planner week header is above its seven stacked days.
  - A real press on a notification was not checked: a script cannot make one. In Chromium a made-up press is refused by the browser; `navigate('/today')` alone moved an open Planner to Today. Left to 7.4.
- [x] 7.3 On the same database, save check-ins and workouts in a loop while a fake sync writes: no error, nothing lost. Verify: the counts are listed here
  - 2026-12-29, real server with a faked intervals.icu: 300 check-in saves (240 days), 208 workouts created and 52 updated in 35.4 s while 638 sync passes wrote; 0 errors, longest request 0.38 s, every saved value equal in the API and in the database, integrity check ok, nothing in the server log.
- [ ] 7.4 **User** (does not block archiving): back up and deploy; in the installed app on the iPhone turn notifications on, send a test, press it, change the time, and wait for the next morning's one
- [ ] 7.5 **User** (does not block archiving): on the iPhone look at the circles in the Planner and the chart on Health; ask Claude how stress and sleep went together

## Workflow follow-up

- Archive with the openspec-archive-change skill.
