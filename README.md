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
2. Open the app over HTTPS, at the address `tailscale serve` prints (see [Deployment](#deployment-ubuntu-server-docker)). Browsers do not offer notifications over plain HTTP, except on localhost.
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

## Deployment (Ubuntu server, Docker)

On the server (Docker with the compose plugin, Tailscale installed):

```
git clone <repo> train-buddy && cd train-buddy
cp .env.example .env        # defaults are fine; compose sets the data dir and binds the container itself
docker compose up -d --build
docker compose ps           # wait for "healthy"
```

Data lives in the named volume `train-buddy-data` (mounted at `/data`). The service restarts after a host reboot (`restart: unless-stopped`) and listens on `127.0.0.1:8420` only.

HTTPS over the tailnet (needed for PWA install): enable HTTPS certificates in the Tailscale admin console, run `sudo tailscale serve --bg 8420` and open the `https://<host>.<tailnet>.ts.net` URL it prints. Fallback if the server cannot run Tailscale: use the Raspberry Pi as a subnet router advertising the server's address, with `tailscale serve` or a reverse proxy there; change the port mapping in `compose.yaml` to `<server-LAN-IP>:8420:8420` and point the Pi at it.

Upgrade: back up first, then rebuild.

```
docker compose stop && docker compose cp train-buddy:/data ./backup-$(date +%F)   # consistent: service stopped
git pull && docker compose up -d --build
```

## Backup and restore

`scripts/backup.sh <data_dir> <dest_dir>` writes a consistent copy of the database (`sqlite3 VACUUM INTO`, safe while the service runs) and of `raw/`. Needs the `sqlite3` CLI. Check a copy with `sqlite3 <dest_dir>/train-buddy.db "PRAGMA integrity_check"`.

Restore: stop the service, replace the contents of the data directory with the backup (`train-buddy.db` and `raw/`), delete any leftover `train-buddy.db-wal` / `-shm` files, start the service.
