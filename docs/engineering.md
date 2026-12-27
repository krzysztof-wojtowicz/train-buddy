# Engineering conventions

Keep it short. Rules that are not followed should be deleted, not added to.

## Principles
1. **Smallest change that satisfies the spec.** No layers, interfaces or config "for later".
2. **Pure core, thin edges.** Domain logic (load calculation, mapping, planning rules) lives in pure functions under `backend/app/domain/` with no I/O. API routes, DB access and external clients are thin wrappers around them.
3. **Explicit over clever.** Readable names, early returns, no metaprogramming.
4. **Fail loudly.** Validate at the boundaries (Pydantic models for API and external payloads). Never swallow exceptions silently.

## Backend (Python)
- Python 3.12, full type hints, and `mypy` must pass. Avoid `Any`; use `TypedDict`/Pydantic for structured data.
- `ruff` handles formatting and linting; do not fight it.
- FastAPI: one router per capability (`app/api/<capability>.py`), with request and response models declared explicitly. Errors are JSON `{"detail": ...}`.
- SQLAlchemy 2.x typed ORM (`Mapped[...]`). Every schema change goes through an Alembic migration; never edit an applied migration.
- Data layers (raw / normalized / derived): see `backend/app/db/README.md`. Raw data is immutable, and derived data must stay rebuildable.
- Time: store UTC (`datetime` with tzinfo). Convert to local time only for display and for "which day" logic, with an explicit timezone.
- Units in storage: SI (meters, seconds, watts, bpm). Format only in the UI.

## Frontend (SvelteKit)
- TypeScript strict. Styles come from `src/lib/tokens.css` variables only; no hardcoded colors.
- Keep the minimalism: one primary action per screen, no decorative elements, English copy.
- Visual rules (figures, boxes, color, motion, copy) are in [`design.md`](design.md); read it before UI work.
- API access goes through one typed client module in `src/lib/api.ts`.
- Controls come from `src/lib/ui/` (`Button`, `Segmented`, `Message`, `Icon`, pickers); no page-local button, toggle or message CSS. Numbers use `Num` / the `.num` class.
- Icons are always vertically centered with the text next to them (`display: inline-flex; align-items: center`).

## Testing strategy
| Level | Where | What | Tooling |
|---|---|---|---|
| Unit | `backend/tests/unit/` | pure domain functions, edge cases, property-style tables | pytest (parametrize) |
| API | `backend/tests/api/` | HTTP behaviour per spec scenario, with a temp data dir and real SQLite | pytest + httpx `TestClient` |
| Contract | `backend/tests/contract/` | external API adapters against recorded JSON fixtures in `tests/fixtures/` | pytest |
| Frontend | `frontend/src/**/*.test.ts` | helpers, components and pages | vitest + happy-dom |

Rules:
- **Write the test first** for domain logic and bug fixes (red, then green).
- Each test is isolated: a fresh `tmp_path` data dir, no shared state, no ordering dependencies.
- No network: pytest runs with `--disable-socket`; in vitest, stub `fetch` for anything that calls the API or polls (e.g. the layout's Offline/health polling). Any live call is a bug.
- No sleeps: wait with `vi.waitFor` or by flushing promises, never with timers.
- Mock only at the system boundary (HTTP client, clock). Never mock our own domain code.
- Use deterministic time: inject a clock and do not call `datetime.now()` inside domain code.
- Coverage is a signal, not a goal: `pytest --cov=app` should stay >= 85% for `app/domain`. Missing scenario tests matter more than the percentage.

### Traceability
Each spec scenario maps to at least one test. Name the test after the scenario and reference it in the docstring:
```python
def test_health_database_unavailable(client_without_db):
    """spec: service-operations / Health endpoint / Database unavailable"""
```
The reviewer checks that every scenario in the change's specs has a matching `spec:` reference (`grep -rn "spec: <capability>" backend/tests frontend/src`).

Two exceptions. They are never a way to skip a test that could be written:
- **manual**: the scenario needs a real device, browser, host or deployment (PWA install, viewport width, host reboot, redeploy, local dev stack). Its task's "Verify" step is the check. Reports list it as `manual: <capability> / <requirement> / <scenario>`.
- **deferred**: the subject does not exist yet (e.g. recomputing derived data before any derived table exists). Reports list it as `deferred: <scenario> -> <change that adds the subject>`. That change must add the test.

## Commits
Conventional style (`feat:`, `fix:`, `test:`, `chore:`), one task group per commit, in English.
