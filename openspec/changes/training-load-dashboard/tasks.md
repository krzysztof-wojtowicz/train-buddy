# Tasks

## 1. Source load in the training record (spec: training-data)

- [x] 1.1 Extend `activity_from_payload` with `source_load` and `source_load_method` (design D1): numeric `icu_training_load` is stored as delivered (0 included), method is the first of `power_load`, `pace_load`, `hr_load` equal to it, else `source`; both `None` without a number. Add the two `Mapped` columns to `Activity`. Verify with unit tests named after the scenarios Source load stored and Source load absent, plus a parametrized table (power match, HR match, pace match, power and HR equal -> power, no match -> source, string or null load -> None) and the recorded fixtures (VirtualRide 22 -> power, Run 42 -> hr)
- [x] 1.2 Add migration `0007`: nullable `activity.source_load` (REAL) and `activity.source_load_method` (TEXT), backfilled with one SQL `UPDATE` over `raw_json` that applies the same rule as 1.1 (pattern of `0006`). Verify with pytest: a fresh DB is at the new head, and Existing activities filled on upgrade (activities inserted at revision 0006 from fixture payloads get the same values `activity_from_payload` gives them); Rebuild from raw keeps the columns filled

## 2. Load rules and read API (spec: training-load, data-store)

- [x] 2.1 Implement `app/domain/load.py` (design D2): `activity_load`, `local_day`, `daily_series`, `weekly_totals`, constant `SRPE_DIVISOR = 6`. Write the tests first. Verify with unit tests named after the scenarios Load from power, Load from heart rate, Source load wins over RPE, Strength session with RPE, Source RPE used, Zero source load treated as missing, No load data, Two sessions on one day, Local day decides, First training day, Rest day decays, Range starts after history, Week split by sport, Empty week, plus edge cases: elapsed time used when moving time is missing, RPE without any duration -> `none`, weeks start on Monday for a Sunday `until`, sports within a week sorted by load
- [x] 2.2 Add router `app/api/load.py` (design D3, D4) with `GET /api/load/daily` and `GET /api/load/weeks`: one query over activities with annotation RPE and effective sport, wellness from `wellness_daily`, values rounded to 2 decimals. Register it in `app/main.py`. Verify with API tests: Series for a range, Day without wellness, Invalid range (start after end, 401 days), No activities stored, Week split by sport, Override moves time between sports, Week count out of range (0, 53), RPE change updates load (PUT feedback then GET daily), New activity after a sync (upsert a fixture payload then GET daily), and data-store / Derived data is rebuildable / Full recompute matches incremental result (a window's series equals the same days of the full-history series)
- [x] 2.3 Measure the compute-on-read cost (design D3): a throwaway script under the scratchpad that fills a temp DB with 5,000 generated activities over 20 years and times `GET /api/load/daily` for 365 days and `GET /api/load/weeks` with the `TestClient`. Verify: both answer in under 300 ms on the Mac; record the numbers in design D3 (if slower, stop and report instead of adding a cache)

## 3. Load in the activity API and screens (spec: activity-log)

- [ ] 3.1 Add `load` and `load_method` to `ActivitySummary` and `ActivityDetail` in `app/api/activities.py`, computed with `activity_load` from the loaded row, annotation RPE and source RPE (design D4). Verify with API tests: Load in the list, Load in the detail, and the feedback PUT response carrying the new load
- [ ] 3.2 Add the load types to `src/lib/api.ts`, a method label map, and show the load with its label in the Activities list entries and the detail header; nothing for `none` (design D6). Verify with vitest page tests: Load shown in the list, Feedback changes the shown load (saveFeedback response with load 90 updates the header), No load shown

## 4. Dashboard (spec: dashboard)

- [ ] 4.1 Add chart tokens `--chart-fitness`, `--chart-fatigue`, `--chart-form`, `--chart-load` to `tokens.css`, an `isoDate` helper to `locale.ts`, and the `getLoadDaily` / `getLoadWeeks` client functions to `api.ts`. Verify with vitest: `tokens.test.ts` checks each chart token at least 3:1 against `--bg`, `isoDate` returns the local date (not UTC) for a late-evening time, and the client functions build the expected URLs
- [ ] 4.2 Implement `src/lib/FitnessChart.svelte` (CTL, ATL, TSB lines and daily load bars on a second scale, legend with date, values and load) and `src/lib/WellnessChart.svelte` (one measure, gaps for nulls), colours from tokens, `ResizeObserver` for width (design D5). Verify: `npm run check` passes and `npm run build` succeeds; behaviour is checked through the page in 4.3 and manually in 5.1
- [ ] 4.3 Replace `src/routes/+page.svelte` with the Dashboard (design D5): current values, range buttons (default 3 months), fitness chart, three wellness charts with "No data" fallback, weekly list for the last 8 weeks with per-sport lines, empty state from `/api/sync/status`. Verify with vitest page tests (fetch stubbed, chart components mocked): Today's values, Default range (requested start is 91 days before today), Change range (1 year refetches daily with a 365-day range and passes it to all charts), Gaps in wellness (null values reach the HRV chart), Measure never recorded, Recent weeks listed, Week without training, No activities

## 5. Real data check (integration)

- [ ] 5.1 Manual: run the dev stack against the synced database. Compare today's CTL/ATL with the intervals.icu fitness page (expect close but not equal values; note the gap in design Risks if it exceeds about 10%), hover the fitness chart, switch all three ranges, check the weekly list against intervals.icu weekly totals for one week, and open the Dashboard at 390 px width. Verify the manual scenario Phone viewport and that hovering shows date, values and load
- [ ] 5.2 Run all quality gates from CLAUDE.md and `grep -rn "spec: training-load\|spec: dashboard\|spec: training-data\|spec: activity-log\|spec: data-store" backend/tests frontend/src` to confirm every scenario in this change's specs has a test or is listed as manual. Verify: all gates pass and the traceability list is complete

## Workflow follow-up

- Sync the delta specs and archive the change after review.
- Roadmap note for `weekly-planner`: the planner reads load and form through `GET /api/load/daily` and `GET /api/load/weeks`.
