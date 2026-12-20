# train-buddy

Self-hosted, single-user training companion (FastAPI + SQLite + SvelteKit). Data comes from intervals.icu.

## Development (macOS, no containers)

Backend (needs Python 3.12 and uv), from `backend/`:

```
uv sync
uv run uvicorn --factory app.main:create_app --reload --port 8420
```

Frontend (Node 24, see `frontend/.nvmrc`), from `frontend/`:

```
npm install
npm run dev
```

Open http://localhost:5420. Requests to `/api` are proxied to the backend on port 8420, so
http://localhost:5420/api/health shows the service status. Settings: see `.env.example`.

### Recording intervals.icu fixtures

Set `TB_INTERVALS_ATHLETE_ID` and `TB_INTERVALS_API_KEY` in `backend/.env`, then from `backend/`:

```
uv run python -m scripts.record_intervals_fixtures
```

It writes anonymized samples to `backend/tests/fixtures/intervals/`. Review them for personal data before committing.

## Deployment (Ubuntu server, Docker)

On the server (Docker with the compose plugin, Tailscale installed):

```
git clone <repo> train-buddy && cd train-buddy
cp .env.example .env        # defaults are fine; compose sets the data dir and binds the container itself
docker compose up -d --build
docker compose ps           # wait for "healthy"
```

Data lives in the named volume `train-buddy-data` (mounted at `/data`). The service restarts after a host reboot (`restart: unless-stopped`) and listens on `127.0.0.1:8420` only.

HTTPS over the tailnet: enable HTTPS certificates in the Tailscale admin console, then on the server run

```
sudo tailscale serve --bg 8420
```

and open the `https://<host>.<tailnet>.ts.net` URL it prints (needed for PWA install). Fallback if the server cannot run Tailscale: run it on the Raspberry Pi as a subnet router advertising the server's address, and use `tailscale serve` or a reverse proxy with a certificate there. The port is published on loopback only, so for this fallback change the mapping in `compose.yaml` to `<server-LAN-IP>:8420:8420` and point the Pi at that address.

Upgrade: back up first, then rebuild.

```
docker compose stop && docker compose cp train-buddy:/data ./backup-$(date +%F)   # consistent: service stopped
git pull && docker compose up -d --build
```

## Backup and restore

`scripts/backup.sh <data_dir> <dest_dir>` writes a consistent copy of the database (`sqlite3 VACUUM INTO`, safe while the service runs) and of `raw/`. Needs the `sqlite3` CLI. Check a copy with `sqlite3 <dest_dir>/train-buddy.db "PRAGMA integrity_check"`.

Restore: stop the service, replace the contents of the data directory with the backup (`train-buddy.db` and `raw/`), delete any leftover `train-buddy.db-wal` / `-shm` files, start the service.

## Data layering

Raw, normalized and derived data follow the rules in [backend/app/db/README.md](backend/app/db/README.md).
