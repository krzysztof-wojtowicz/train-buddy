# Tasks

## 1. Backend (spec: activity-segments / Per-step plan scores; activity-analysis / Plan comparison API)

- [ ] 1.1 `domain/segments.match()` returns `steps` and `kept` (design D1). Write unit tests first: Scores per pair, No step scores when approximate. The Plan match formula tests stay green. Verify with the backend gates
- [ ] 1.2 Public `target_text`, and the expanded steps aligned with `estimate().segments` (design D2). Write unit tests first: same length and types for a workout with a repeat, and target text for zone, watts, pace and none. The `workout_text` tests stay green. Verify with the backend gates
- [ ] 1.3 `PlanCompareOut` in the detail API, built in `_detail` (design D3). Write API tests first: Paired comparison, Approximate comparison, No comparison without a match, plus a step without duration having no score. Verify with the backend gates

## 2. Frontend (spec: activity-analysis / Laps card on the detail screen, Plan view in the laps card, Plan step table, Approximate plan view)

- [ ] 2.1 `api.ts` types for `plan`, and the Plan option with initial selection in `LapsTable` (design D4). Write tests first: Plan chosen on opening, No plan option without a comparison. Laps shown, Single lap still shown, No laps shows detected and Switch to detected stay green. Verify with the frontend gates
- [ ] 2.2 Plan view: the two profiles scaled to one axis and the totals line (design D4). Write tests first: Two profiles on one axis (box widths), Totals line. Verify with the frontend gates
- [ ] 2.3 Step table with the score colors, row hover shading the paired segment, the approximate note and the narrow layout (design D4, D5). Write tests first: Step rows, Step without target, Weak step, Row highlight with the chart, Laps differ from steps. Verify with the frontend gates
- [ ] 2.4 Manual check on a real structured workout (e.g. a Zwift ride from the planner) at 390 px and desktop: the table fits without horizontal scrolling, and the hover shading matches the step. Then run the full gates from CLAUDE.md and `grep -rn "spec: activity-analysis / Plan\|spec: activity-analysis / Approximate plan\|spec: activity-analysis / Laps card\|spec: activity-segments / Per-step" backend/tests frontend/src`, covering every scenario in this change's specs
