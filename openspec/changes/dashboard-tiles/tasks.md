# Tasks

## 1. Dashboard helpers (spec: dashboard / Current form, Form zones, Sport-colored weekly load)

- [ ] 1.1 Implement `src/lib/form.ts` with `weekChange`, `formZone`, `familyLoads` and the family display-name map (design D1, D4). Write the tests first. Verify with vitest in `form.test.ts`: Change against last week (`+3` from 48.6 vs 45.2), No change (`0`), No entry a week ago (`null`, matched by date not index), Zone boundaries (every value from the scenario), Segments by family (Run 150 + Trail run 30 + Ride 120 -> run 60%, ride 40%, fixed family order), Week without load (no segments), unknown sport key counts as `other`

## 2. Dashboard layout (spec: dashboard / Current form, Latest wellness value, Sport-colored weekly load, Dashboard on a phone)

- [ ] 2.1 Tiles: replace the current-values `<dl>` with three tiles showing value, change (`Num`, `--muted`) and on Form the zone in its zone color (design D1, D2). Verify with page tests: Today's values (existing test stays green), Change against last week, No entry a week ago, Form zone ("Optimal" for -12.6)
- [ ] 2.2 Cards: fitness chart in a full-width card, wellness measures as cards with the latest value above the chart, three across from 768 px (design D2, D3). Verify with page tests: Latest value shown (62 ms when the last two days are missing), Latest value follows the range (value changes after picking 1 year), Measure never recorded and Gaps in wellness stay green. Desktop wellness row is `manual: dashboard / Dashboard on a phone / Desktop wellness row`, checked in 3.2
- [ ] 2.3 Weekly view: per-week family bar (`aria-hidden`), family dot on every sport row, legend of present families; remove the old `--chart-load` share bar (design D4). Verify with page tests: Segments by family (segment widths and `--sport-<family>` backgrounds), Week without load (no segments), Legend lists present families (only Run and Gym), Recent weeks listed and Week without training stay green; delete the obsolete "sport with zero week load has an empty share bar" test only if its behaviour is covered by Week without load

## 3. Integration check

- [ ] 3.1 Run all frontend gates (`npm run check && npm run lint && npm run test -- --run`) and `npm run build`, confirm the backend is untouched (`git diff --stat main -- backend` is empty). Verify with the command output
- [ ] 3.2 Visual check in a browser on real data, desktop and 390 px: Phone viewport (three tiles in one row, wellness cards stacked, no horizontal scroll), Desktop wellness row, zone color readable, sport colors match the legend. Verify by listing each manual scenario as checked in the group report

## Workflow follow-up

- Validate with `openspec validate dashboard-tiles --strict`, then archive and sync the `dashboard` spec.
