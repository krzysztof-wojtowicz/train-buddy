# Tasks

## 1. Skeleton primitive (spec: app-shell / Skeleton placeholders, Placeholder animation)

- [ ] 1.1 `--skeleton`, `--skeleton-shine` and `@keyframes skeleton-shimmer` in `tokens.css` with the reduced-motion rule (design D2), and `lib/ui/Skeleton.svelte` with `w`, `h` and `radius` (design D1). Write tests first: Shimmer (the component has the `skeleton` class and is `aria-hidden`), Reduced motion (the tokens.css rule exists, in `tokens.test.ts`). Verify with the frontend gates

## 2. Dashboard and Settings (spec: app-shell / Skeleton placeholders, Content replaces its placeholder, Actions keep a busy button)

- [ ] 2.1 Dashboard: the form tiles, Recovery, Last activity, week card, calendar and fitness chart are rendered at once with `Skeleton` in place of their values while each request is pending (design D3, D4). Write tests first: Dashboard loading, Content arrives in place (Recovery resolved alone: its card has values, the others still have placeholders). Existing dashboard tests stay green. Verify with the frontend gates
- [ ] 2.2 Settings: the sync section shows placeholder lines until the first status arrives; "Sync now" is disabled while running. Write tests first: Settings loading, Sync now running. Verify with the frontend gates

## 3. Activities list and detail (spec: app-shell / Skeleton placeholders, Content replaces its placeholder)

- [ ] 3.1 Activities: 6 placeholder tiles before the first page, 3 below the list while loading more, removed on error (design D3). Write tests first: Activities first page loading, Loading more activities, Load fails. Verify with the frontend gates
- [ ] 3.2 Activity detail: header, summary values, zones and laps placeholders until the detail arrives; chart and map placeholders until the streams arrive (design D4). Write tests first: Activity detail loading, Charts load after the detail. Verify with the frontend gates

## 4. Planner and integration (spec: app-shell / Skeleton placeholders, Content replaces its placeholder)

- [ ] 4.1 Planner: 7 day-tile placeholders in the active week and compact placeholders in the rows until the weeks arrive; scrolling and "Load earlier weeks" keep the weeks already on screen (design D4). Write tests first: Planner loading. The Loading weeks tests stay green. Verify with the frontend gates
- [ ] 4.2 Manual check at 390 px and desktop width with throttled network: open every screen and confirm the placeholders match their content and nothing below moves when it arrives (manual: app-shell / Content replaces its placeholder / Content arrives in place). Then run the full gates from CLAUDE.md and `grep -rn "spec: app-shell / Skeleton placeholders\|spec: app-shell / Placeholder animation\|spec: app-shell / Content replaces\|spec: app-shell / Actions keep" frontend/src`, covering every scenario in this change's spec
