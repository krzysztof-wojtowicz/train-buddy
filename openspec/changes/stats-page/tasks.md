# Tasks

## 1. Domain (spec: stats / Weekly stats API, Zone times per week, Threshold history API)

- [x] 1.1 `domain/stats.py:group_of` with a parametrized unit test mirroring `weekGroup` (design D1). Verify with the backend gates
- [x] 1.2 `weekly_stats(...)` (design D2). Write unit tests first: Week with two groups, Empty week inside the range, Zones summed, Activity without zones, plus feel and RPE means ignoring activities without feedback. Verify with the backend gates
- [x] 1.3 `threshold_series(...)` (design D3). Write unit tests first: FTP raised, eFTP from wellness, No values, plus the last activity of a day winning. Verify with the backend gates

## 2. API (spec: stats / Weekly stats API, Plan compliance per week, Threshold history API)

- [x] 2.1 `api/stats.py` with `GET /stats/weeks` including plan compliance from `weeks()` (design D2), registered in `main.py`. Write API tests first: Week with two groups, Hidden activity, Range too long (and `to` before `from`), Week mostly done, Future workouts not counted. Verify with the backend gates
- [x] 2.2 `GET /stats/thresholds` (design D3). Write API tests first: FTP raised, eFTP from wellness (stored wellness from the fixture shape), No values. Verify with the backend gates

## 3. Screen frame and navigation (spec: app-shell / Top-level navigation; stats / Stats screen range, Stats loading and empty states)

- [ ] 3.1 `lib/api.ts` clients and types, a `stats` icon, and the nav link after Activities. Write tests first: Destination order (with Stats), Navigate to Stats. Verify with the frontend gates
- [ ] 3.2 `routes/stats/+page.svelte` header with presets and `DateRangePicker`, parallel loads, card frames with skeletons and the empty state (design D4, D6). Write tests first: Default range (request dates on 2026-12-23), Pick one year, Custom range, Loading, Empty range. Verify with the frontend gates

## 4. Sections (spec: stats / Threshold cards, Sport split, Weekly volume chart)

- [ ] 4.1 Threshold cards (design D4). Write tests first: FTP card, Faster threshold pace, Series without values. Verify with the frontend gates
- [ ] 4.2 Sport split card (design D4). Write tests first: Two groups, Group without distance. Verify with the frontend gates
- [ ] 4.3 Weekly volume bars with the Time/Distance/Load toggle and the tooltip (design D4). Write tests first: Toggle distance, Week details on hover. Verify with the frontend gates

## 5. Weekly table (spec: stats / Weekly table, Zone heat cells)

- [ ] 5.1 Table with the group toggle, compliance colors and row links (design D5). Write tests first: Pick a group, Open the week in the Planner, Compliance colors. Verify with the frontend gates
- [ ] 5.2 Zone heat cells and the phone layout with the zone share bar (design D5). Write tests first: Strongest cell (tint percent of the column max), Phone rows (zone bar rendered, zone columns hidden by the media rule). Verify with the frontend gates
- [ ] 5.3 Manual check on real data at 390 px and 1280 px for 12 weeks and 1 year: the table and bars fit without horizontal scrolling, the tints are readable, and the numbers agree with the Dashboard week card for one week (manual: stats / Zone heat cells / Phone rows). Then run the full gates from CLAUDE.md and `grep -rn "spec: stats\|spec: app-shell / Top-level navigation" backend/tests frontend/src`, covering every scenario in this change's specs
