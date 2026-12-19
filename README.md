# train-buddy

Self-hosted, single-user training companion (FastAPI + SQLite + SvelteKit). Data comes from intervals.icu.

## Development (macOS, no containers)

Backend (needs Python 3.12 and uv), from `backend/`:

```
uv sync
uv run uvicorn --factory app.main:create_app --reload --port 8420
```

Frontend (Node 22, see `frontend/.nvmrc`), from `frontend/`:

```
npm install
npm run dev
```

Open http://localhost:5420. Requests to `/api` are proxied to the backend on port 8420, so
http://localhost:5420/api/health shows the service status. Settings: see `.env.example`.

## Backup and restore

`scripts/backup.sh <data_dir> <dest_dir>` writes a consistent copy of the database (`sqlite3 VACUUM INTO`, safe while the service runs) and of `raw/`. Needs the `sqlite3` CLI. Check a copy with `sqlite3 <dest_dir>/train-buddy.db "PRAGMA integrity_check"`.

Restore: stop the service, replace the contents of the data directory with the backup (`train-buddy.db` and `raw/`), delete any leftover `train-buddy.db-wal` / `-shm` files, start the service.

## Data layering

Raw, normalized and derived data follow the rules in [backend/app/db/README.md](backend/app/db/README.md).
