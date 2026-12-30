# runtime

Product name: `runtime`, always in lower case; `train-buddy`, the former name, remains the internal identifier (repository, database, Docker volume, event and push IDs).

Single-user training companion: FastAPI + SQLite (`backend/`, Python 3.12, uv, SQLAlchemy 2 + Alembic) and a SvelteKit static SPA (`frontend/`) served by the backend. Data comes from intervals.icu, optionally Garmin (HRV range, VO2 max) and Open-Meteo (weather); runs in Docker on a Raspberry Pi 5. Dev and deploy commands: `README.md`.

Specs live in `openspec/specs/`; work is planned as changes in `openspec/changes/<change>/` (proposal, design, specs, tasks: the source of truth for what to build). Planned ones: `openspec/ROADMAP.md`; active changes: `openspec list`; past ones are in `openspec/changes/archive/`.

## Language
- Chat with the user in Polish. Everything in the repo (code, comments, docs, specs, UI copy, commit messages) is in English.

## Quality gates (all must pass before a task is ticked)
```
cd backend  && uv run ruff format --check . && uv run ruff check . && uv run mypy app && uv run pytest -q
cd frontend && npm run check && npm run lint && npm run test -- --run
```
Report a gate only from a run after the last edit. Never claim a gate passed that you did not run.

## Working rules
- Read `docs/engineering.md` before writing code or tests (conventions, testing strategy, traceability).
- Write code ponytail-style (skill `ponytail`, level full): the smallest complete change that satisfies the task and its spec. Spec, gates and docs/engineering.md take precedence.
- Every spec scenario needs a test that names it. Tests never hit the network.
- Do not commit unless the user asks. Work on a branch `change/<change-name>` off `dev`, merged back into `dev`; never on `dev` or `main` directly.
- `main` is what the Raspberry Pi runs. Move it to `dev` only when the user asks for a release (README: Branches and releases).

## Multi-agent workflow
- `/orchestrate <change>` runs implementer -> tester -> reviewer -> fix, one task group at a time.
- Agents: `implementer` (code + tests), `tester` (scenario coverage and edge cases, test code only), `reviewer` (read-only, diff-scoped).
- Subagents return compact reports. Pass paths and task ids, not file contents.
