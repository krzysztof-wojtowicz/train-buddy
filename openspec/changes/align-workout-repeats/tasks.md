# Tasks

## 1. Repeat headers in the estimate (spec: training-plan)

- [ ] 1.1 In `app/domain/workout_text.py`, apply a repeat header only when it is the first line or follows a blank line; otherwise ignore it (multiplier 1) and record the stripped header line. Add `ignored_repeats: list[str]` to `Estimate` (a tuple is fine inside the frozen dataclass if the API serialises it as a list). Update the existing Steps with repeats test to the new text. Write the new tests first. Verify with unit tests named after Steps with repeats, Repeat header inside a block, Header after a blank line, Header after free text, Labelled repeat block (still 1440 s as first line), and an API test that `POST /api/plan/estimate` and the week view return `ignored_repeats`

## 2. Form warning (spec: planner)

- [ ] 2.1 Add `ignored_repeats` to the `Estimate` type in `src/lib/api.ts` and show one warning line per ignored header under the estimate in `src/lib/WorkoutForm.svelte`, e.g. `"3x" is ignored: add a blank line before it so intervals.icu repeats the block.`, styled with existing tokens. Verify with a vitest form test named after Ignored repeat warned (estimate stub returns `ignored_repeats: ["3x"]`) and that no warning shows for an empty list

## 3. Check (integration)

- [ ] 3.1 Run all quality gates from CLAUDE.md and `grep -rn "spec: training-plan\|spec: planner" backend/tests frontend/src` for the scenarios of this change. Verify: all gates pass and every scenario of this change has a test

## Workflow follow-up

- Sync the delta specs, archive the change and merge to `main`.
