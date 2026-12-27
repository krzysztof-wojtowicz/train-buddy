# Tasks

Each group is one implementer run on the model named in its heading. Read only the design decisions and spec requirements it names. Existing tests with `steady` or `unwell` are updated in the same group with their `spec:` references renamed. Run after `mobile-foundations`, on a branch from it. The groups run in order: the frontend needs the new API.

## 1. Step types and segments in the backend (implementer: sonnet, reviewer: opus) (D1, D2)

- [x] 1.1 `domain/workout_steps.py`: five types, cues, intensity part. Tests: training-plan / Workout steps; plan-push / Workout text from steps. Verify with their test files
- [x] 1.2 `domain/segments.py`: the rule of D2, test first, `DETECT_VERSION` 2, `EDGE_MAX_S` deleted. Tests: activity-segments / Segment classification (all). Verify with BE gates

## 2. Check-in, illness and MCP (implementer: sonnet, reviewer: sonnet) (D4, D5)

- [x] 2.1 `unwell` out of the check-in model and API; readiness limited by an illness event. Tests: check-in / Daily check-in record; readiness / Illness or injury limits readiness (first day, last day, day after). Verify with their test files
- [x] 2.2 Instructions, tool description and training context. Tests: mcp-server / Working guidance, Daily state in the training context. Verify with the MCP tests

## 3. Migration (implementer: sonnet, reviewer: opus) (D3)

- [x] 3.1 Migration `0023` for steps, templates, segments, corrections and check-ins; delete the placeholder `unwell` line in `domain/check_in.py` with it. Tests on a database at `0022` with rows of every kind: training-plan / Stored steady steps are converted; activity-segments / Stored steady segments are converted; check-in / Former illness reports are kept in the note; the converted segment type equals `classify` for a lone segment of every zone. Verify with the migration tests and BE gates
- [x] 3.2 `docs` and `README.md`: no mention of the removed type or flag. Verify: `grep -rni "steady\|unwell" backend/app frontend/src docs README.md` finds only migrations and unrelated words, listed here (the frontend part after group 4)
  - Backend, docs, README (after 3.1): `grep -rni "steady\|unwell" backend/app docs README.md` finds nothing; the only mentions in code are in `backend/migrations` and tests. No docs or README edit was needed.
  - Frontend (after group 4): `grep -rni "steady\|unwell" frontend/src` finds only two tests named after spec scenarios, "Steady color by zone" (`lib/ui/WorkoutProfile.test.ts`) and "Steady step type" (`routes/planner/step-builder.svelte.test.ts`).

## 4. Frontend (implementer: sonnet, reviewer: sonnet) (D1)

- [x] 4.1 Types, builder toggle, chips, profile colors, `--step-steady` removed. Tests: workout-editor / Step rows, Workout profile; activity-analysis / Segment type chips. Verify with FE gates
- [x] 4.2 `CheckInCard` and `lib/api.ts` without the flag. Tests: check-in / Check-in form, Check-in updates readiness. Verify with FE gates

## 5. Final check (implementer: sonnet, reviewer: sonnet)

- [ ] 5.1 All gates of CLAUDE.md and `openspec validate simplify-steps-and-check-in --strict`. Verify: all pass after the last edit
- [ ] 5.2 Upgrade a throwaway demo database made at `0022` with steady steps, templates, corrections and a flagged check-in, start the app on it and open Planner, an activity, Today and the workout dialog at 402x874 and 1512x982: no error, no "Steady", the five types readable in the toggle. Never use the user's `data/`. Verify: the results are listed here
- [ ] 5.3 **User** (does not block the next change): back up the database before deploying this change, then look at one old easy run and one planned week

## Workflow follow-up

- Archive with the openspec-archive-change skill after `mobile-foundations`.
- Next: `/orchestrate responsive-polish all`, on a branch from this one.
