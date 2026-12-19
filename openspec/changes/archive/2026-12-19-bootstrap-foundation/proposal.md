# Proposal

## Why

train-buddy is a self-hosted, minimalist training companion for a single athlete. It brings together Garmin data (via intervals.icu), subjective feedback, weekly planning and an MCP interface for AI agents, and it covers multiple sports. The repository is currently empty. Every later feature (sync, activity log, dashboard, planner, MCP) needs a shared runtime, storage layer, sport model and UI shell, so these have to exist first.

## What Changes

- Introduce a Python/FastAPI backend that serves a JSON API and the built single-page frontend from one process.
- Introduce SQLite storage with versioned migrations applied at startup. Introduce a data directory layout for the database and raw files (e.g. original FIT files). Adopt a three-layer data model: raw, normalized, derived.
- Introduce a sport catalog covering running (incl. trail), cycling (incl. indoor), swimming, padel, disc golf, strength, mobility (stretching/foam rolling) and orienteering. Add a configurable mapping from external activity types to catalog sports.
- Introduce a dark-themed, English-language SPA shell with navigation placeholders for Dashboard, Activities, Planner and Settings. The shell is installable as a PWA.
- Introduce operational basics: environment-based configuration, a health endpoint, structured logging and a Docker Compose deployment for the home Ubuntu (x86_64) server. Local development runs on macOS without Docker.
- Record the overall architecture and the roadmap of follow-up changes (`intervals-sync`, `activity-log`, `training-load-dashboard`, `weekly-planner`, `mcp-server`, `server-deployment`) in the design. Development stays local until the final version; the first server deployment is the last change.

## Capabilities

### New Capabilities
- `service-operations`: runtime configuration, health reporting, logging and deployability of the train-buddy service.
- `data-store`: persistent storage, schema migrations, data directory layout and the raw/normalized/derived layering rules.
- `sport-catalog`: the set of supported sports and the mapping of external activity types onto them.
- `app-shell`: the dark, English, installable web UI shell and its top-level navigation.

### Modified Capabilities
- None (no existing specs).

## Impact

- New codebase: `backend/` (Python 3.12+, FastAPI, SQLAlchemy + Alembic, uv) and `frontend/` (SvelteKit with adapter-static, TypeScript).
- New deployment artifacts: `Dockerfile`, `compose.yaml`, `.env.example`.
- The host is a home Ubuntu x86_64 server with 1 TB NVMe, reachable only over Tailscale. Tailscale currently runs on a Raspberry Pi 5 in the same network.
- No external integrations yet. intervals.icu arrives in the `intervals-sync` change.
