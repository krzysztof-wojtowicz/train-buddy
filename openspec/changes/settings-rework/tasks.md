# Tasks

## 1. Navigation and Dashboard entry (spec: app-shell / Top-level navigation; dashboard / Settings button on the Dashboard)

- [ ] 1.1 `+layout.svelte` links Dashboard, Planner, Activities, with no match on `/settings` (design D1). Update the layout tests and retag the old gear-icon assertion. Write tests first: Destination order, Settings outside the bar, Destinations have icons and labels. Navigate between sections and Reload keep passing. Verify with the frontend gates
- [ ] 1.2 Gear link in the Dashboard header (design D2). Write tests first: Open Settings (href `/settings`, accessible name "Settings"), Gear in the empty state. Verify with the frontend gates

## 2. Settings screen (spec: intervals-sync / Settings screen shows sync; settings / Settings layout, Thresholds card)

- [ ] 2.1 `syncSummary(status)` in `lib/api.ts` replacing `syncLines`, with unit tests written first: Up to date, Sync running, Error after the last success (and an older error ignored), Backfill in progress, Not configured, auth failure as error (design D3). Verify with the frontend gates
- [ ] 2.2 Sync card in `routes/settings/+page.svelte` with dot, state, label/value pairs and "Sync now", Skeleton lines before the first status, and polling kept (design D3, D5). Write page tests first: Not configured, Sync now from Settings, Up to date, Sync running, Error after the last success, Backfill in progress. Verify with the frontend gates
- [ ] 2.3 Thresholds card from three `getZones` calls with zone chips and the intervals.icu note, and the two-column grid (design D4, D5). Write tests first: Ride thresholds, Run pace, Family without values, Read-only, Thresholds unavailable. Verify with the frontend gates
- [ ] 2.4 Manual check at 390 px and 1280 px: Desktop columns, Phone column (manual: settings / Settings layout / both scenarios), and that the gear is centered with the title. Then run the full gates from CLAUDE.md and `grep -rn "spec: settings\|spec: app-shell / Top-level navigation\|spec: dashboard / Settings button\|spec: intervals-sync / Settings screen" frontend/src`, covering every scenario in this change's specs
