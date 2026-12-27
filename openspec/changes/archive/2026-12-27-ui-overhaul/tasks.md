# Tasks

Each group is one implementer run. Read only the design decisions and spec requirements it names. Existing tests that assert replaced behaviour are updated in the same group, with their `spec:` references renamed to the new requirement; never left failing or deleted without a replacement. "FE gates" / "BE gates" are those in CLAUDE.md.

## 1. Backend fields and race goals (D7, D8, D11)

- [x] 1.1 `race` in `GoalType` and the target rule in `api/goals.py`; descriptions in `mcp/write.py` and `mcp/read.py`. Tests in `tests/api/test_goals.py` and `test_mcp.py`: goals / Race goals (with, without a finish time, with a family), mcp-server / Save goals and notes / Race goal from the chat. Verify with those files
- [x] 1.2 Effective `rpe` and `feel` in the activity list (`api/activities.py`). Test: activity-log / Activity list API / Feedback in the list. Verify with `tests/api/test_activities.py`
- [x] 1.3 `moving_time_s` in `/load/daily` (`api/load.py`). Tests: training-load / Daily series API / Moving time per day, Day without activities. Verify with `tests/api/test_load.py`, then BE gates
- [x] 1.4 Matching types in `frontend/src/lib/api.ts`: `GoalType` with `race`, `ActivitySummary.rpe/feel`, `LoadDay.moving_time_s`, `PlanDay.load`; the `race` entry in `TYPE_LABELS` and `unit` that the types then need. Verify with FE gates

## 2. Navigation (D1, D2, D3)

- [x] 2.1 Icons and the `size` prop in `lib/ui/Icon.svelte`. Test: app-shell / Icon navigation / Distinct dashboard and stats icons. Verify with `routes/layout.test.ts`
- [x] 2.2 `lib/Nav.svelte` in `+layout.svelte`: links, `.more`, card style, sidebar and bottom card, `--nav-width`, `--bar-height`, safe area in `app.html`; wordmark removed. Tests: app-shell / Icon navigation (all scenarios). Verify with `routes/layout.test.ts`
- [x] 2.3 Phone menu: open, close (pick, Escape with focus return, outside press, Menu), `inert`, animation, reduced motion. Tests with a stubbed `matchMedia`: app-shell / Phone menu (all scenarios). Verify with `routes/layout.test.ts`
- [x] 2.4 Sliding marker. Tests with stubbed `offsetTop`/`offsetLeft`: app-shell / Sliding navigation marker (all scenarios)
- [x] 2.5 Remove the gear from the Dashboard header and its tests; README: Settings opens from the navigation. Verify with FE gates

## 3. Form widget and projection (D4)

- [x] 3.1 `FitnessChart`: `projection`, dashed series, `onhover`, no legend, 200 px. Tests in `routes/charts.svelte.test.ts`: dashboard / Projected form on the chart (Two weeks ahead, Nothing planned as falling values passed through), dashboard / Fitness chart / One widget without legend. Verify with that file
- [x] 3.2 `lib/FormWidget.svelte` with tiles, readout and chart, used by `routes/+page.svelte`, which loads the 3 plan weeks. Tests in `routes/page.test.ts`: dashboard / Chart hover drives the tiles (all), Projected form on the chart (Planned load counts: the plan API's values reach the chart, Plan unavailable), Current form (existing tests updated). Verify with FE gates

## 4. Compact calendar (D5)

- [x] 4.1 Week rows as links, compact cells, one plan request; drop `Cell.href` from `lib/calendar.ts`. Tests in `routes/MonthCalendar.test.ts` and `lib/calendar.test.ts`: dashboard / Calendar week links (all). Verify with those files
- [x] 4.2 Event ribbons. Tests: dashboard / Calendar event ribbons (all). Verify with FE gates

## 5. Dashboard columns, Last activity, Next workout (D6, D7)

- [x] 5.1 `feedback` on `ActivityTile`, set by `LastActivity`. Tests: dashboard / Last activity card / Feedback shown, Feedback partly set, Feedback not set; the Activities screen shows no such text. Verify with `routes/page.test.ts` and `routes/activities/page.test.ts`
- [x] 5.2 `lib/NextWorkout.svelte` and its pick in the page. Tests: dashboard / Next workout card (all). Verify with `routes/page.test.ts`
- [x] 5.3 Column layout. Tests: dashboard / Dashboard column layout, the DOM order of Stacked on a phone; the other scenarios are `manual` in 9.2. README: Dashboard line. Verify with FE gates

## 6. Goals (D8, D9)

- [x] 6.1 `lib/goals.ts`: race parse, format, value text and name. Tests first in `lib/goals.test.ts`: goals / Goal dialog / Enter a finish time, Invalid finish time. Verify with that file
- [x] 6.2 `GoalsCard`: one column, equal rows, race countdown. Tests in `routes/goals.test.ts`: goals / Race goals (Race with a finish time, Race countdown), Equal goal rows (both: same line structure in every row, `title` on the name). Verify with that file
- [x] 6.3 `GoalDialog`: paired rows, unit in the field, race target, event sets the deadline. Tests: goals / Goal dialog (Paired fields, Enter a finish time, Invalid finish time, Race without target), Event sets the deadline (all). Verify with FE gates

## 7. Weekly table (D10)

- [x] 7.1 Columns, spacer, Units, plan as counts, tone by counts, one Time column. Tests in `routes/stats/table.test.ts` and `lib/stats.test.ts`: stats / Weekly table (One time column, Compliance colors updated), Equal zone cells (Same badge size, as one track definition for Z1-Z7), Zone heat cells (existing). Verify with FE gates

## 8. Training heatmap, thresholds removed (D11)

- [x] 8.1 Delete `ThresholdCards.svelte`, `getThresholds`, the threshold helpers in `lib/stats.ts`, their tests, and `/stats/thresholds` with `threshold_series` and its tests. Move the spec references of the kept tests to stats / Smooth range change of the Stats sections. Verify: `grep -rniE "ThresholdCards|threshold_series|stats/thresholds|getThresholds" backend/app backend/tests frontend/src` is empty, then FE and BE gates
- [x] 8.2 `heatLevel` in `lib/stats.ts`, test first: stats / Training heatmap / Square strength
- [x] 8.3 `lib/ActivityHeatmap.svelte` above the range sections, with skeleton, totals, hover, links and failure message. Tests in `routes/stats/heatmap.test.ts`: stats / Training heatmap (Independent of the range, Current week, Several activities on a day), Heatmap details and links (both), Heatmap on narrow screens / Heatmap unavailable; Stats loading and empty states / Empty range keeps the heatmap. README: Stats line. Verify with FE gates

## 9. Backdrop and final check (D12)

- [x] 9.1 Backdrop on the Dashboard, `--card-bg` in `Card` and `tokens.css`, exception in `docs/engineering.md`. Tests: dashboard / Animated backdrop (Backdrop on the Dashboard, Other pages, Reduced motion backdrop as a check of the CSS, Contrast on the backdrop in `lib/tokens.test.ts`). Verify with FE gates
- [x] 9.2 All gates from CLAUDE.md, then in a browser at 1280, 800, 390 and 360 px, against the local backend without saving anything: every page has no horizontal scroll; sidebar and phone menu animate and cover nothing; tiles do not move on chart hover and the dashed lines join; calendar, columns and goal rows match the layout scenarios; the weekly table fits at 1280 px with equal zone cells; the heatmap starts at the newest week on a phone. Fix what differs and list the `manual` scenarios checked. Checked with synthetic data: dashboard / Dashboard column layout (Calendar beside the form widget, Goals in the right column, Tablet viewport), app-shell / Responsive layout (all), stats (Phone heatmap, Table fits). Not checked: safe-area insets on a real phone in landscape

## Workflow follow-up

- Archive with the openspec-archive-change skill, and update the Purpose lines of the `stats` (threshold trends) and `dashboard` specs then.
