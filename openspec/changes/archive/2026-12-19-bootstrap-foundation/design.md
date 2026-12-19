# Design

## Context

Greenfield repository. See proposal.md for motivation. Constraints:

- **Single user, self-hosted.** Production runs on a home Ubuntu server (Intel x86_64, 1 TB NVMe), reachable only over Tailscale. No public exposure, no multi-tenancy.
- **Development** happens natively on a MacBook (Apple Silicon). Docker is used only for production.
- **Integration strategy (decided):** intervals.icu is the only integration layer. Garmin devices (Forerunner 955, Edge 840) sync to Garmin Connect, and Garmin Connect syncs to intervals.icu (official connection). intervals.icu pushes planned workouts to Garmin and Zwift (Zwift Training API; only workouts tagged *Indoor* reach Zwift). Strava is out of scope because of its 2024+ API terms on AI use and subscription gating. Direct unofficial Garmin APIs are not used. They broke in March 2026 when Garmin changed its auth.
- **Language:** UI, code, docs and specs in English.

## Goals / Non-Goals

**Goals:**
- A runnable skeleton that every follow-up change extends without restructuring.
- A storage layout that already fits GPS streams, FIT files and years of history.
- A visual baseline (dark tokens, layout, navigation) so feature changes only add screens.

**Non-Goals:**
- Any intervals.icu calls, activity tables, charts or MCP endpoints (covered by later changes, see Roadmap).
- Authentication. Access control is provided by the Tailscale network boundary (see Risks).
- A UI for editing the sport mapping. This change exposes it via the API only.

## Decisions

### D1. Python 3.12 + FastAPI, managed with uv
The Garmin/FIT ecosystem (`fitparse`/`fitdecode`), the data tooling (pandas/numpy for CTL/ATL and trends) and the official MCP Python SDK are all Python. On a single-user server, performance is not a concern.
*Alternatives:* Rust/axum (thin analytics ecosystem, slower iteration); Node (weaker numeric tooling).

### D2. SQLite (WAL) + SQLAlchemy 2.x + Alembic
One user and roughly thousands of activities: SQLite is enough, has no daemon, and a backup is a file copy via `sqlite3 .backup` / `VACUUM INTO`. Alembic runs migrations at startup (`upgrade head` before serving).
*Alternatives:* Postgres (extra service, no benefit at this scale).

### D3. Three data layers
| Layer | Examples | Rule |
|---|---|---|
| raw | original `.fit` files under `raw/fit/YYYY/MM/`, verbatim API JSON in `raw_json` columns | immutable, replaced as a whole |
| normalized | activity, wellness_daily, feedback, planned_workout, streams | what the app reads |
| derived | daily_load (CTL/ATL/TSB), records | cache, always rebuildable |

Time-series streams (lat, lng, alt, hr, power, cadence, speed) will be stored **one row per activity** with each channel as a compressed array BLOB, not one row per sample. Activities are always read whole, and 1 Hz × 1 h × ~400 activities/yr would otherwise mean about 10M rows/yr. GPX is generated on export and never stored. (The tables themselves come in `intervals-sync`; this change only fixes the layout and rules.)

### D4. Frontend: SvelteKit (adapter-static) + TypeScript
The output is static and served by FastAPI, so there is no Node runtime in production. It has a small bundle and handles rich interactions (drag-and-drop planner, map/chart hover sync) better than HTMX.
Chosen now for later changes: **uPlot** for time-series charts (fast, small), **MapLibre GL** for maps (dark style; self-hosted Protomaps tiles possible later). Styling uses plain CSS custom properties as design tokens, with no UI framework, to keep the minimal look under control.
*Alternatives:* HTMX + Jinja (simpler, but the planner and synchronized map/chart interactions would fight it); React (heavier, no advantage here).

### D5. One process, one port
FastAPI mounts `/api/*` routers and serves `frontend/build` with an SPA fallback to `index.html`. In development, the Vite dev server proxies `/api` to uvicorn on `:8420`.

### D6. Sport catalog as seeded reference tables
`sport` (key, name, family, has_gps, indoor) and `sport_mapping` (source, external_type, sport_key) are seeded by migration. Built-in sports are inserted with stable keys and never renamed. Unmapped types resolve to `other` and are recorded in `sport_mapping` with `sport_key = 'other'` and an `auto` flag, so the user can review them.
Default intervals.icu mappings: Run→run, TrailRun→trail_run, Ride/MountainBikeRide/GravelRide→ride, VirtualRide→indoor_ride, Swim/OpenWaterSwim→swim, WeightTraining→strength, Yoga/Workout→mobility. Padel, disc golf and orienteering type names are to be confirmed against real data in `intervals-sync` (see Open Questions).

### D7. Deployment
A multi-stage Dockerfile (Node builds the frontend, then a `python:3.12-slim` runtime with uv), `compose.yaml` with `restart: unless-stopped`, the data volume mounted at `/data`, and a health check that calls `/api/health`. The target platform is `linux/amd64`. Builds happen on the server (`docker compose up -d --build` from a git checkout), so the Mac's arm64 architecture does not matter.

### D8. Network access and HTTPS
Recommended: install Tailscale on the Ubuntu server itself and expose the app with `tailscale serve` (HTTPS with an automatic `*.ts.net` certificate). The PWA install and service worker need HTTPS.
Fallback: the existing Raspberry Pi 5 node acts as a subnet router and/or runs `tailscale serve` proxying to the server's LAN address.
*Why:* a direct node gives the server its own MagicDNS name and certificate, with no dependency on the Pi staying up.

### D9. Repository layout
```
backend/   app/ (api/, core/config.py, db/, domain/), migrations/, tests/
frontend/  src/ (lib/tokens.css, routes/), static/ (manifest, icons)
openspec/
Dockerfile  compose.yaml  .env.example  README.md
```
Quality gates (see CLAUDE.md, conventions in docs/engineering.md): `ruff` + strict `mypy` + `pytest` with sockets disabled (backend); `svelte-check` + `eslint`/`prettier` + `vitest` (frontend).

## Roadmap (follow-up changes)

```
1 bootstrap-foundation  (this)
2 intervals-sync          adapter, 90-day initial sync, background backfill
                          (newest -> oldest), FIT files + streams, wellness,
                          polling scheduler (no webhooks: server is not public)
3 activity-log            list, detail (map + synced chart), RPE 1-10 /
                          quality / comment
4 training-load-dashboard load_method per activity (power | hr | srpe | none),
                          sRPE for non-GPS sports, CTL/ATL/TSB seeded from
                          intervals.icu values, athlete_threshold history
5 weekly-planner          planned_workout in intervals.icu workout text format,
                          one-way push to intervals.icu events (Indoor tag ->
                          Zwift), done/modified/skipped matching
6 mcp-server              read state + create plan tools (streamable HTTP)
7 server-deployment       first deploy to the Ubuntu server (compose, D7),
                          Tailscale HTTPS (D8), PWA install check over HTTPS,
                          end-to-end smoke test incl. restart after host reboot
Changes 1-6 are developed and tested locally on macOS; the server is
deployed once, in change 7.
Later: orienteering map overlays & splits, calendar push (Google / iCloud
CalDAV), self-hosted map tiles, goals & periodization, plan proposals
with in-UI acceptance, daily check-in, body notes.
```

## Risks / Trade-offs

- [No app-level auth; anyone on the tailnet can access the app] → The tailnet is personal. Bind to a private interface only and never port-forward. Add a token for the MCP endpoint in change 6.
- [SQLite write contention once the background sync runs] → WAL mode, short transactions, a single writer for sync jobs.
- [Dependency on intervals.icu] → The adapter stays isolated behind one module in change 2. Raw FIT files are kept locally so history survives a provider change.
- [Dev on arm64 Mac vs prod amd64] → Pure-Python or wheel-available dependencies only. Images are built on the server.
- [PWA requires HTTPS] → Tailscale serve certificates (D8). Over plain HTTP the app still works, just without being installable.

## Migration Plan

First deployment (change 7, `server-deployment`): clone the repo on the server, create `.env` from `.env.example`, run `docker compose up -d --build`, then `tailscale serve` for HTTPS. Rollback: check out the previous tag and rebuild. Alembic downgrades are not guaranteed, so take a backup of `/data` before every upgrade (documented in the README).

## Open Questions

- Exact intervals.icu type names for padel, disc golf and orienteering. They are resolved by the editable mapping, so no spec change is needed.
- Whether to install Tailscale on the server or reuse the Pi as a subnet router (D8). Both work with the same app build. Decided in `server-deployment`.
