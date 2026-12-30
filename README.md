# runtime

Self-hosted, single-user training companion (FastAPI + SQLite + SvelteKit) on top of intervals.icu:

- Dashboard: training load with a two-week projection, recovery, last activity, next workout, week totals, compact calendar and goals with progress.
- Planner: a scrolling list of weeks with event ribbons, week plans, plan-vs-done match and push to intervals.icu.
- Activities: log and analysis (charts, zones, running dynamics, feedback) with typed laps, detected or from the device, a workout profile per activity and a step-by-step plan-vs-actual view.
- Stats: training-days heatmap of the last 53 weeks, sport split, weekly volume and a weekly table with heart-rate zones and plan compliance.
- Health: HRV, resting HR, sleep, steps and floors over time, with 7-day averages and baselines; VO2 max and race time estimates.
- Settings (opened from the navigation): sync and Garmin status, the thresholds read from intervals.icu, athlete notes, notifications, the calendar subscription and how to connect Claude.
- Workouts: structured step builder and templates.
- MCP server: Claude reads training data and saves plans, goals and notes (see [Connect Claude](#connect-claude)).

What each part does in detail: `openspec/specs/`.

The product is called `runtime`. `train-buddy`, the former name, remains the internal identifier (repository, database, Docker volume, IDs).

## Development (macOS, no containers)

Backend (Python 3.12, uv), from `backend/`:

```
uv sync
uv run uvicorn --factory app.main:create_app --reload --port 8420
```

Frontend (Node 24, `frontend/.nvmrc`), from `frontend/`:

```
npm install
npm run dev
```

Open http://localhost:5420; `/api` is proxied to port 8420 (e.g. `/api/health`). Settings: `.env.example`.

Recording intervals.icu fixtures: set `TB_INTERVALS_ATHLETE_ID` and `TB_INTERVALS_API_KEY` in `backend/.env`, then from `backend/` run `PYTHONPATH=. uv run python scripts/record_intervals_fixtures.py [--dynamics]`. It writes anonymized samples to `backend/tests/fixtures/intervals/` (see its README). Review them for personal data before committing.

## Today

`/today` (the "Today" button on the Dashboard) shows readiness, the day's workouts, a short check-in and the weather. The check-in button carries a dot until today is filled in.

Weather needs a town: search for it in Settings, on the Weather card. The forecast comes from [Open-Meteo](https://open-meteo.com) without a key. Only the typed town name and the picked town's coordinates, rounded to two decimals, leave the server.

## Notifications

Once a day, at 07:00 by default, the server sends your devices a notification with readiness and today's planned workouts. There is nothing to configure on the server apart from the time zone:

1. Set `TZ` (e.g. `TZ=Europe/Warsaw`) in the server's `.env` and run `docker compose up -d`. Without it the set time is read as UTC.
2. Open the app over HTTPS, at the address `tailscale serve` prints (see [Deployment](#deployment-raspberry-pi-5-docker)). Browsers do not offer notifications over plain HTTP, except on localhost.
3. On an iPhone, add the app to the Home Screen (Safari > Share > Add to Home Screen) and open it from there.
4. In Settings > Notifications turn "This device" on, allow notifications and press "Send a test".

The time is shared by all devices; each one is turned on by itself. A device added after today's time, or after today's notification was sent, gets its first one the next day.

What leaves the server: each notification goes through the push service of the browser's maker (Apple, Google, Mozilla), so the server needs outbound internet access. The text is encrypted for the device and the service cannot read it. It does see the device's push address, the time and size of each message, the server's public key and a fixed placeholder contact address, never your name, email or host.

The key the devices subscribed with is stored in the database, so a backup keeps them working. After a lost database, open Settings on each device once; if the switch is off, turn it on again.

## Garmin (optional)

Set `TB_GARMIN_API_KEY` (a key for Garmin's Personal API, from your own account) in `backend/.env`, or in `.env` on the server, and restart. The sync worker then reads the running and cycling VO2 max and the balanced HRV range: the last 365 days once, afterwards from 7 days before the last successful read at most every 3 hours. It runs only when intervals.icu is configured. Settings > Sync shows when it last worked or why it failed; an expired key needs a new one here.

Recording its fixtures: from `backend/` run `PYTHONPATH=. uv run python scripts/record_garmin_fixtures.py`. Review the files in `backend/tests/fixtures/garmin/` before committing.

## Connect Claude

The backend offers an MCP server at `/mcp`, on localhost only. With it running, add it to Claude Code:

```
claude mcp add --transport http --scope user runtime http://localhost:8420/mcp
```

When Claude Code asks for permission, allow only the read tools (`get_training_context`, `get_weeks`, `get_season`, `list_activities`, `get_activity`, `get_zones`, `get_health_history`) for good, so it still asks before any change.

## Calendar subscription

`GET /api/calendar.ics` is a read-only feed of planned workouts (all-day events, 28 days back and everything ahead, without skipped ones). Settings > Calendar shows the address for the host you are on, with a Subscribe link and a Copy button (copying needs HTTPS or localhost). On an iPhone, open Settings over the tailnet and press Subscribe, or add the address under Calendar > Add Subscription Calendar. The device must be on the tailnet, and the calendar app decides how often it refreshes.

Set `TZ=Europe/Warsaw` (your zone) in the server `.env` so that "today" in the container is your local date, not UTC.

## Branches and releases

- `change/<name>`: one change, branched off `dev` and merged back into it when finished.
- `dev`: finished changes, run and tried on the Mac with its own database.
- `main`: what the server runs. A release moves it to `dev`: `git switch main && git merge --ff-only dev && git push`, then [update the server](#update-and-roll-back).

Both instances read the same intervals.icu account, but only production (`TB_ENV=prod`, set by Compose) can push workouts to it.

## Deployment (Raspberry Pi 5, Docker)

Needs a 64-bit system, Docker with the Compose plugin (2.24 or newer) and Buildx (0.17 or newer): check with `docker compose version` and `docker buildx version`.

**Before the first start, bring the whole training history into intervals.icu.** The app lists old history once, on its first sync, and later looks only at the last 30 days. For Garmin, request a data export, copy the download link from Garmin's e-mail and paste it in the intervals.icu settings under "Import All Garmin Data". Then check there that the oldest activities are present and recent ones are not doubled.

1. Check that port 8420 is free; this should print nothing: `ss -ltn | grep 8420`
2. Get the code and create the settings:

   ```
   git clone <repo> train-buddy && cd train-buddy    # the main branch
   cp .env.example .env && chmod 600 .env
   nano .env
   ```

   Set `TZ` (e.g. `TZ=Europe/Warsaw`), `TB_INTERVALS_ATHLETE_ID`, `TB_INTERVALS_API_KEY` and, if used, `TB_GARMIN_API_KEY`. Leave the rest; Compose sets the data directory and production mode.
3. Start it:

   ```
   docker compose up -d --build
   docker compose ps           # wait for "healthy"
   ```

4. The app listens on the Pi itself only (`127.0.0.1:8420`). From another computer open a tunnel with `ssh -L 8421:localhost:8420 <user>@<pi>` and go to http://localhost:8421.
5. Settings > Sync shows the import: the last 90 days first, then older activities with the oldest date reached. Several years take an hour or more; it continues after a restart.
6. Set up the [backup](#backup-and-restore).

Data lives in the named volume `train-buddy-data` (mounted at `/data`). The service starts again after a reboot.

HTTPS (needed for notifications and installing the app on a phone), with Tailscale: enable HTTPS certificates in its admin console, run `sudo tailscale serve --bg 8420` and open the `https://<host>.<tailnet>.ts.net` address it prints.

### Update and roll back

```
scripts/backup-offsite.sh
git pull && docker compose up -d --build
```

To go back, `git switch --detach <previous commit>` and run `docker compose up -d --build`. If the update changed the database schema, restore the backup made before it as well.

## Backup and restore

`scripts/backup-offsite.sh` stores an encrypted copy of the database and `raw/` in Cloudflare R2 with [restic](https://restic.net), while the service runs. It keeps 14 daily and 12 monthly copies; unchanged files are stored once. The settings in `.env` are not part of it.

Set up, on the server:

1. In Cloudflare R2 create a bucket and an API token with "Object Read & Write" for that bucket only.
2. `cp .env.backup.example .env.backup && chmod 600 .env.backup` and fill it in. Create the password with `openssl rand -hex 32` and **keep a copy of it off the server**: without it no backup can be read.
3. `docker compose run --rm backup init`, once.
4. `scripts/backup-offsite.sh`; it ends with "Backup finished".
5. Run it every night: `crontab -e`, then add

   ```
   15 3 * * * $HOME/train-buddy/scripts/backup-offsite.sh >> $HOME/runtime-backup.log 2>&1
   ```

Nothing alerts you when a backup fails, so check now and then that the newest copy is from last night: `docker compose run --rm backup snapshots`.

Restore: `scripts/restore-offsite.sh [snapshot]`, by default the latest copy. It stops the service, replaces the data, checks the database and starts the service again. The replaced database stays as `/data/train-buddy.db.old`. On a new machine first do steps 1 and 2 of the deployment and put `.env.backup` in place.

For a local copy on the Mac, `scripts/backup.sh <data_dir> <dest_dir>` does the same to a directory, without encryption (needs the `sqlite3` CLI).
