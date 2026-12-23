# Design

## Context

`_detail()` in `api/activities.py` finds the fulfilled workout (`_fulfilled`) and its `Estimate` (with `segments`: type, duration, intensity per expanded step), then `Stored.match()` calls `domain/segments.match()`. That function already pairs one to one (device first, then detected), or splits into 100 parts when approximate, and computes a score for each pair before taking the weighted mean. `workout_steps._target()` already writes the target text for intervals.icu ("Z4 HR", "250-265w", "4:10-4:00/km Pace"). `LapsTable.svelte` renders the heading with the plan match, a `Segmented` Device/Detected toggle, a `WorkoutProfile` and the table, and drives the lap shading on the chart through a hover callback.

## Goals / Non-Goals

**Goals:**
- Reuse the existing pairing and scoring, the profile component and the table. No second matching algorithm.

**Non-Goals:**
- No pairing of steps to detected segments by time when the counts differ (decision from exploration: approximate shows profiles and totals only).
- No target-hit percentage from the streams (time in target range). A possible later change.
- No plan comparison on the Activities list or the Planner tiles: they keep the score.

## Decisions

### D1. `match()` returns the pair scores
`Match` gains `steps: tuple[int, ...] | None`, the rounded `100 x score` of each pair when paired, `None` when approximate. Pairs are in the order of `plan` after dropping steps without duration, so `match` also returns the planned indices it kept (`kept: tuple[int, ...]`). The API then maps scores back to the full step list and leaves steps without duration with no score. This is a pure change with unit tests (Scores per pair, No step scores when approximate). The existing formula tests stay unchanged.

### D2. Step list with targets from the steps, not the estimate
`Estimate.segments` has no target, so the API expands `w.steps` with the existing `_flat` and labels each step with `_target(t, swim)` (made public as `target_text`). The expansion order is the same as the estimate's, so index i of the steps is segment i. A unit test pins this: same length, same types.

### D3. API shape
```
ActivityDetail.plan: PlanCompareOut | None
PlanCompareOut { workout_name, planned_duration_s, planned_load,
                 steps: [{ type, duration_s, intensity, target }],
                 source: 'device' | 'detected' | None,
                 step_scores: list[int | None] | None }
```
It is present exactly when `plan_match` is present. `plan_match` stays for the heading and the existing clients. Done values (duration, averages) are not repeated: the client reads `segments[source][i]`.

### D4. Frontend: Plan option in `LapsTable`
The toggle options become `[plan?, device?, detected?]`, and the initial value is the first one. In the Plan view:
- Two `WorkoutProfile`s (planned from `plan.steps`, done from the shown source's segments), each in a box whose width is its duration over the longer of the two, left-aligned (scenario Two profiles on one axis).
- With `source`, a table: the planned columns (chip, length via `formatClock`, target or "–") and the done columns (duration, HR, power when any segment has power, pace or speed by family, same formatters as the laps rows), and the score as `Num` colored by `--success`, `--warning` or `--danger`. Row hover calls the existing lap-hover callback with the paired segment's index.
- Totals line: `Planned {clock} · {load}` and `Done {clock} · {load}` in muted labels with `Num` values.
- Without `source`: the note text from the spec in a muted line, and no table.
*Alternative:* a separate "Plan vs actual" card above the laps. Rejected: it duplicates the profile and the hover wiring, and the user preferred extending the laps widget.

### D5. Mobile
The Plan table drops the target column below 480 px and shows the target under the step length instead, so it fits 360 px without horizontal scrolling. The score column stays.

## Risks / Trade-offs

- [Steps whose length is a lap (press lap) have a planned 600 s default] → they are shown as "Lap" in the length cell, and their score follows the formula as today.
- [A workout edited after the activity changes the comparison] → accepted: the score already behaves this way.
