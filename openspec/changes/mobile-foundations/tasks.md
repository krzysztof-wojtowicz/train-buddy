# Tasks

Each group is one implementer run on the model named in its heading. Read only the design decisions and spec requirements it names, and `docs/design.md` before any UI work. Existing tests that assert replaced behaviour are updated in the same group. Scenarios about real layout, touch or a device are `manual`: happy-dom has no layout. They are measured in group 7 and listed there.

Browser checks use a throwaway demo database and an own server, never the user's running one, at 402x874 and 874x402 (touch, `isMobile`, device scale 3) and 1512x982. Headless Chromium needs `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` for the map.

| Wave | Groups | Why |
|---|---|---|
| 1 | 1, 3, 4 | dialog and focus; navigation and hover; charts |
| 2 | 2, 5 | option lists need the dialog; Planner and Dashboard need the scroll margin |
| 3 | 6 | the workout dialog needs 1 and 2 |
| 4 | 7 | checks |

Groups of one wave overlap only in `lib/tokens.css`. Running all groups in numeric order is always correct.

## 1. Dialog, page behind, focus (implementer: sonnet, reviewer: opus) (D1, D2, D3)

- [x] 1.1 `lib/ui/Dialog.svelte`: fixed header and footer, scrolling body, phone width and height, `tall` prop, safe area. Tests: app-shell / Dialogs on a phone (structure; the measured scenarios are `manual`). Verify with `lib/ui` tests
- [x] 1.2 Lock the page behind an open dialog without a sideways shift. Tests: app-shell / Page behind a window is locked. Verify with FE gates
- [x] 1.3 Focus goes to the dialog itself; Tab, trap, Escape and return unchanged. Tests: app-shell / Shared dialog, No field is focused on opening (all dialogs of the app: workout, event, goal, delete confirmation). Verify with FE gates

## 2. One layer for option lists (implementer: sonnet, reviewer: opus) (D3, D4)

- [x] 2.1 `lib/ui/Popover.svelte` with desktop placement and the phone sheet; Popover API stand-in in the test setup. Tests first for the placement function: below, above, both clamps. Tests: app-shell / Option lists in one layer. Verify with the new test file
- [x] 2.2 `SportPicker`, `OptionPicker`, `ZonePicker` on it, own positioning code deleted. Tests: activity-log / Sport filter picker; app-shell / No field is focused on opening. Verify with FE gates
- [x] 2.3 `DateRangePicker`, `WeekPicker` and the templates menu on it, `portal` deleted when unused. Tests: app-shell / Date range picker within the viewport; workout-library / Fill from a template (still green). Verify: `grep -rn "innerHeight\|use:portal" frontend/src/lib` finds no second positioning code, and FE gates

## 3. Phone navigation and hover (implementer: sonnet, reviewer: sonnet) (D5, D6)

- [x] 3.1 `lib/Nav.svelte`, `--bar-height` and `main` padding: attached bar, safe areas, menu out of the bar. Tests: app-shell / Responsive layout, Phone menu. Verify with FE gates
- [x] 3.2 All `:hover` rules inside `@media (hover: hover)`, `mouseenter` handlers ignore touch, and the test that guards it. Tests: app-shell / No hover effects on touch screens, Shared cards. Verify with that test and FE gates
- [x] 3.3 `docs/design.md`: rules for hover, focus on opening, dialogs, option lists and the two reference devices. Verify: it agrees with D1-D6

## 4. Charts under a finger (implementer: sonnet, reviewer: opus) (D7)

- [x] 4.1 Touch plugin in `lib/chart-style.ts` for all uPlot charts. Tests with dispatched pointer events: app-shell / Charts follow a finger; dashboard / Chart hover drives the tiles; activity-analysis / Charts synchronized with the map. Verify with `lib/chart-style` and chart tests
- [x] 4.2 The same in `WeeklyVolume` and `ActivityHeatmap`. Tests: stats / Volume and heatmap under a finger. Verify with FE gates
- [x] 4.3 A press on a lap or step row shades its segment on touch. Tests: activity-analysis / Lap rows on a touch screen. Verify with `LapsTable` tests and FE gates

## 5. Planner list and Dashboard header (implementer: sonnet, reviewer: opus) (D8, D9, D11)

- [x] 5.1 The active week comes first; earlier weeks only on request. Tests: planner / Week list, Loading weeks. Verify with `routes/planner` tests
- [x] 5.2 Switching below 1100 px as one movement, scroll margin, `lib/anchor.ts` reduced to what the wide layout needs. Tests: planner / Switching animation. Verify with `routes/planner` and `lib/anchor` tests
- [x] 5.3 Planner skeleton on the grid of `WeekRow`. Tests: planner / Planner placeholder; app-shell / Skeleton placeholders. Verify with FE gates
- [x] 5.4 Range toggle present from the start. Tests: dashboard / Header stays in place while loading. Verify with FE gates

## 6. Workout dialog on a phone (implementer: sonnet, reviewer: sonnet) (D10)

- [x] 6.1 `Segmented` with equal shrinking parts that may wrap, marker in both directions. Tests: app-shell / Shared single-choice toggle (still green), Toggle fits its container. Verify with `lib/ui` tests
- [x] 6.2 `WorkoutForm` and `StepBuilder`: shrinking grids, stacked step editor, 44 px row buttons, opened or moved step kept in view, `tall`. Tests: workout-editor / Workout dialog on a phone. Verify with FE gates
- [x] 6.3 Measure the workout, event, goal and delete dialogs and the activity edit mode at 402x874 and 874x402: `scrollWidth <= clientWidth` for the dialog and its body while adding, opening and moving steps into and out of a repeat, with every target kind. Fix what overflows. Verify: the numbers are listed here

  Measured in headless Chromium, 58 checks per viewport, 0 problems (`scrollWidth <= clientWidth`, no control past the right edge, no cut toggle label, marker on the chosen part, open step in view):

  | Box | 402x874 | 874x402 | 1512x982 |
  |---|---|---|---|
  | workout (add, edit), event, goal dialog and body | 402 <= 402 | 874 <= 874 | 478 <= 478 |
  | activity edit: page / main / form | 402 / 402 / 370, none wider | 874 / 810 / 778, none wider | 1512 / 1448 / 1416, none wider |
  | workout dialog size across all steps | 402x866 | 874x394 | varies with content (not a phone) |
  | move and remove buttons | 44 px | 44 px | 32 px |

  Found and fixed: at 402 px absolute heart-rate or pace fields inside a repeat made the body 424 px wide. The longest sport name of the demo ("Orienteering") fits without an ellipsis, so the cut itself was not seen. The delete confirmation is the armed button inside each dialog.

## 7. Final check (implementer: sonnet, reviewer: sonnet)

- [ ] 7.1 All gates of CLAUDE.md and `openspec validate mobile-foundations --strict`. Verify: all pass after the last edit
- [ ] 7.2 Chromium at the three sizes with touch emulation: every `manual` scenario of this change; every page without horizontal scroll; every option list opened, scrolled to its end and picked from; the page behind a dialog does not move; a chart dragged sideways and a page scrolled from a chart; the week switched up and down with the header position recorded over time (one direction only). Verify: the results are listed here, with what was not checked
- [ ] 7.3 **User** (does not block archiving the other tasks' work or the next change): on the iPhone, as an installed app: the bar at the bottom; scrolling behind an open dialog, with the keyboard too; no keyboard on opening a dialog; dragging on a chart; switching weeks during momentum scrolling; the sport list on Activities. Report what is wrong as fix items

## Workflow follow-up

- Archive with the openspec-archive-change skill before `simplify-steps-and-check-in` is archived.
- Next: `/orchestrate simplify-steps-and-check-in all`, on a branch from this one.
