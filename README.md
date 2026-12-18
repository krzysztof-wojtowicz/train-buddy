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
