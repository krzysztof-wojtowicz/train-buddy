# Tasks

## 1. Backend (spec: health / Wellness series API)

- [x] 1.1 `GET /wellness/series` in `api/wellness.py` with the raw fields (design D1). Write API tests first: Day with all values, Value not reported, Range too long (and `to` before `from`). Verify with the backend gates

## 2. Shared pieces (spec: app-shell / Top-level navigation; dashboard / Recovery card opens Health; health / Metric chart)

- [x] 2.1 `health` icon and the Health nav link, five-item bottom bar (design D5). Write tests first: Destination order (with Health), Navigate to Health. Verify with the frontend gates, and Five destinations on a phone by hand at 360 px (manual)
- [x] 2.2 Recovery card as a link to `/health` (design D6). Write tests first: Open Health from the Dashboard. The Recovery card tests stay green. Verify with the frontend gates
- [x] 2.3 `WellnessChart` `height`, `average` and `band` props, and `rolling7` in `lib/metrics.ts` (design D3, D4). Write tests first: `rolling7` with gaps, HRV band (band props drawn), Missing days (nulls kept). Dashboard charts stay green. Verify with the frontend gates

## 3. Health screen (spec: health / Health screen range, Metric tiles, Metric chart, Health layout, Health loading and empty states)

- [x] 3.1 `routes/health/+page.svelte` header with presets and `DateRangePicker`, parallel loads of series and recovery, skeletons and the empty state (design D2). Write tests first: Default range, Pick 90 days, Loading, Empty range. Verify with the frontend gates
- [x] 3.2 Metric tiles from the metric list with the Recovery color rules and the sleep quality labels (design D2, D3). Write tests first: Tiles shown, Sleep quality labels, Metric without data. Verify with the frontend gates
- [x] 3.3 Tile selection and the large chart (design D3, D4). Write tests first: Select sleep, HRV band, Hover a day, and arrow keys moving the choice. Verify with the frontend gates
- [x] 3.4 Manual check on real data at 390 px, 768 px and 1280 px: Phone layout and the one-row tiles on desktop (manual: health / Health layout / Phone layout), and that the chart reads well for 30 days and 1 year. Then run the full gates from CLAUDE.md and `grep -rn "spec: health\|spec: app-shell / Top-level navigation\|spec: dashboard / Recovery card opens" backend/tests frontend/src`, covering every scenario in this change's specs
