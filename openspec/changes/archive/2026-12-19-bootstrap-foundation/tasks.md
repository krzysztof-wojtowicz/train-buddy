# Tasks

## 1. Repository scaffolding

- [x] 1.1 Create the repo layout from design D9 (`backend/`, `frontend/`, root `README.md`, `.gitignore` covering `.env`, `data/`, `node_modules/`, `.venv/`, `frontend/build/`) and verify `git status` shows no generated or secret files
- [x] 1.2 Initialize the backend with uv (Python 3.12; deps: fastapi, uvicorn, pydantic-settings, sqlalchemy, alembic; dev: pytest, pytest-cov, pytest-socket, httpx, ruff, mypy; configure ruff, strict mypy and pytest `--disable-socket --allow-unix-socket` in pyproject; asyncio, and so `TestClient`, needs a unix socketpair) and verify `uv run ruff format --check . && uv run ruff check . && uv run mypy app && uv run pytest -q` all run
- [x] 1.3 Initialize the frontend with SvelteKit + TypeScript + adapter-static, prettier, eslint, svelte-check and vitest (scripts: `check`, `lint`, `test`, `build`), and verify `npm run check && npm run lint && npm run test -- --run && npm run build` succeed and `frontend/build/index.html` exists

## 2. Service operations (spec: service-operations)

- [x] 2.1 Implement settings (data dir, host, port, log level, env mode: dev/prod) with pydantic-settings and `.env` support, plus `.env.example`. Verify with pytest: defaults load, the data dir override works, an invalid port fails with an error naming the setting
- [x] 2.2 Implement logging: JSON single-line in prod, readable in dev. Verify with a pytest that captures stdout in prod mode and asserts each line parses as JSON with timestamp/level/message
- [x] 2.3 Create the FastAPI app factory with the `/api` router, a 404 JSON handler for unknown `/api/*` paths and static serving of `frontend/build` with SPA fallback. Verify with pytest: `/activities` returns the index page, `/api/nope` returns 404 JSON
- [x] 2.4 Implement `GET /api/health` (version, database status, schema revision; 503 on DB failure). Verify with pytest covering both the healthy and the unreachable-DB cases
- [x] 2.5 Configure the Vite dev proxy `/api` -> `localhost:8420` and document the dev commands in README (backend: `uv run uvicorn ... --reload`, frontend: `npm run dev`). Verify by following the README on the Mac and seeing the health status in the browser

## 3. Data store (spec: data-store)

- [x] 3.1 Set up the SQLAlchemy engine for SQLite in the data dir with WAL and `foreign_keys=ON` pragmas on every connection. Verify with a pytest that the pragmas are active and that an FK violation raises
- [x] 3.2 Set up Alembic and run `upgrade head` at app startup before serving, failing hard on error. Verify with pytest: a fresh data dir gets a DB at head; an intentionally broken migration makes startup exit non-zero and leaves the DB at the previous revision with no partial schema (SQLite DDL is only transactional if Alembic runs each migration in a transaction the pysqlite driver does not autocommit)
- [x] 3.3 Implement the raw file storage helper (`raw/<kind>/YYYY/MM/<id>.<ext>`, creates dirs, atomic whole-file replace). Verify with pytest for path layout and whole-file replacement
- [x] 3.4 Add a backup script (`sqlite3 .backup` / `VACUUM INTO` + copy of `raw/`) and document backup and restore in README. Verify by running a backup while the server handles requests and opening the copy with `sqlite3 ... "PRAGMA integrity_check"`
- [x] 3.5 Document the raw/normalized/derived layering rules in `backend/app/db/README.md`, so later changes follow them. Verify the document exists and is linked from the root README

## 4. Sport catalog (spec: sport-catalog)

- [x] 4.1 Create a migration for the `sport` and `sport_mapping` tables, seeding the built-in sports (keys, names, families, has_gps, indoor) and the default intervals.icu mappings from design D6. Verify with a pytest that all required keys exist with the correct attributes (e.g. `indoor_ride` indoor/no GPS, `orienteering` outdoor/GPS)
- [x] 4.2 Implement the resolver: external type -> sport. Unknown types return `other` and are recorded as auto entries. Verify with pytest for known, unknown and overridden types
- [x] 4.3 Add API endpoints: `GET /api/sports`, `GET /api/sport-mappings`, `PUT /api/sport-mappings/{source}/{external_type}`. Verify with pytest API tests, including the override taking effect

## 5. App shell (spec: app-shell)

- [x] 5.1 Define the design tokens in `src/lib/tokens.css` (dark palette, spacing, type scale) and the base global styles. Verify that body/secondary text tokens reach >= 4.5:1 contrast against the background (documented contrast check in the file header)
- [x] 5.2 Build the layout with responsive navigation (sidebar on desktop, bottom bar under ~768 px) linking to Dashboard, Activities, Planner and Settings, with an active state. Verify manually at 390 px and 1440 px widths that all destinations are reachable without horizontal scroll
- [x] 5.3 Add placeholder routes for the four destinations (English copy) and a locale helper (Monday week start, metric formatting). Verify that a reload on `/planner` via the backend-served build shows the Planner, and that a unit test of the helper confirms Monday as the first day
- [x] 5.4 Add a backend connectivity indicator that polls `/api/health` and shows "offline" on failure. Verify by stopping the backend while the UI is open and watching the indicator appear and then clear after restart
- [x] 5.5 Add the PWA manifest, icons, dark `theme-color` and a minimal service worker (app-shell caching only, never API responses). Verify with vitest that the manifest is standalone with existing 192/512 icons and a theme color matching the tokens, and that the service worker never intercepts `/api/*`. The Lighthouse installability check over HTTPS moves to the `server-deployment` change

## 6. Deployment (spec: service-operations)

- [x] 6.1 Write a multi-stage Dockerfile (Node build -> python:3.12-slim + uv, linux/amd64) and verify `docker build` succeeds and the container serves `/api/health`
- [x] 6.2 Write `compose.yaml` (data volume at `/data`, `restart: unless-stopped`, healthcheck on `/api/health`, bind to a private interface). Verify that `docker compose up -d` shows a healthy service and that data persists across `docker compose up -d --build`
- [x] 6.3 Document server deployment in README: clone, `.env`, compose up, Tailscale HTTPS via `tailscale serve` on the server (with the Pi subnet-router fallback), and backup before upgrades. Verify the README section covers each step. The real deployment to the Ubuntu server over the tailnet moves to the `server-deployment` change

## 7. Deferred

Development stays local on macOS until the feature set is complete. The end-to-end smoke test on the server (fresh volume -> startup migrates -> `/api/health` OK -> sports listed -> UI navigation on a phone over Tailscale -> PWA installs -> the container restarts after a host reboot) is part of the `server-deployment` change (roadmap item 7).
