# train-buddy

Self-hosted, single-user training companion (FastAPI + SQLite + SvelteKit static SPA). Data comes from intervals.icu. It runs on a home Ubuntu x86_64 server behind Tailscale. Specs and plans live in `openspec/`. Architecture decisions are in the active change's `design.md`.

## Language
- Chat with the user in Polish. Everything in the repo (code, comments, docs, specs, UI copy, commit messages) is in English.

## Layout
- `backend/` Python 3.12, uv, FastAPI, SQLAlchemy 2 + Alembic. Tests in `backend/tests/`.
- `frontend/` SvelteKit + TypeScript, adapter-static, served by the backend.
- `openspec/changes/<change>/` proposal, design, specs, tasks (the source of truth for what to build).

## Quality gates (all must pass before a task is ticked)
```
cd backend  && uv run ruff format --check . && uv run ruff check . && uv run mypy app && uv run pytest -q
cd frontend && npm run check && npm run lint && npm run test -- --run
```
If a gate is not set up yet (early scaffolding), say so explicitly. Never claim it passed.

## Working rules
- Read `docs/engineering.md` before writing code or tests. It holds the conventions and the testing strategy.
- Write code ponytail-style (skill `ponytail`, level full): the smallest complete change that satisfies the task and its spec. All agents preload it. Spec, gates and docs/engineering.md take precedence.
- Every spec scenario needs at least one test that names it (see docs/engineering.md#traceability).
- Tests never hit the network. External APIs are tested against recorded fixtures.
- Do not commit unless the user asks. Work on a branch `change/<change-name>`, never on `main`.

## Multi-agent workflow
- `/orchestrate <change>` runs the loop: implementer -> tester -> reviewer -> fix, one task group at a time.
- Agents: `implementer` (writes code + tests), `tester` (spec-scenario coverage, edge cases, test code only), `reviewer` (read-only, diff-scoped).
- Subagents return compact reports, never file dumps. Pass paths and task ids, not file contents.
