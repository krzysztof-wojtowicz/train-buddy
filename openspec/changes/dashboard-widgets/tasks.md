# Tasks

## 1. Week distance in the API (spec: training-load / Weekly totals API)

- [x] 1.1 Add `distance_m` to `ActivityRow` and to the rows of `weekly_totals`, plus `distance_m: float | None` on the sport and week totals and on `SportOut`/`WeekOut` (design D3). Write tests first in the existing load domain and API tests: Distance by sport, Sport without distance. Week split by sport, Override moves time between sports, Empty week and Week count out of range stay green. Verify with the backend gates

## 2. Dashboard without wellness, new layout and week distance (spec: dashboard / Dashboard widget layout, Week totals by sport, Fitness chart, Page-wide range toggle, Animated range change, Dashboard empty state)

- [x] 2.1 Remove the wellness cards from `+page.svelte` and move the wellness page tests to a direct `MetricCard` component test without `spec:` tags (design D2). Update the Change range, Dates without time, Range grows zooms out, Range shrinks zooms in, Reduced motion and No activities tests to the fitness chart only. Verify with the frontend gates
- [x] 2.2 Add `distance_m` to `LoadWeek` types and show time, distance and load columns per sport and in total, with "–" for null (design D4). Write tests first: Distance by sport, Sport without distance. Last week by default and Week without training stay green. Verify with vitest
- [x] 2.3 Add the `.widgets` two-column grid with the left column (Last activity slot, week card) and the right column (calendar slot), one column below 768 px (design D1). Verify with a page test that checks the DOM order Last activity, week card, calendar. Desktop widget columns, Phone viewport and Desktop tile column are `manual: dashboard / Dashboard widget layout / <scenario>`, checked in 5.2

## 3. Last activity card (spec: dashboard / Last activity card)

- [x] 3.1 `src/lib/LastActivity.svelte` and the page loading it with `listActivities({ limit: 1 })` (design D5). Write tests first: Newest activity shown, Card opens the activity (the card's link points at `/activities/<id>`), Activity without distance. Verify with vitest

## 4. Calendar (spec: dashboard / Month calendar, Calendar day entries, Calendar day links)

- [x] 4.1 Month helpers `monthStart`, `addMonths`, `monthLabel` in `locale.ts` and `calendarDays` in `src/lib/calendar.ts` (design D6, D7). Write tests first in `locale.test.ts` and `calendar.test.ts`: Current month by default (grid starts Monday 30 November 2026, today flagged), Done and planned days, Fulfilled plan shows once, Skipped workout, Single activity day, Day with plans, Empty day, and more than 3 entries giving "+n". Verify with vitest
- [x] 4.2 `src/lib/MonthCalendar.svelte` in the right column: weekday header, month label, arrows, parallel `getPlanWeek` per shown Monday with a stale-response guard, error message on failure (design D6). Write component tests: Next month (label and requests for January 2027), the stale response of a previous month is ignored, dots carry accessible names. Verify with the frontend gates

## 6. Round 2: layout, groups, calendar and track (spec: dashboard / Level widget columns, Week sport groups, Recent weeks only, Week totals by sport, Month calendar, Last activity card)

- [x] 6.1 Week sport groups: `weekGroup`, `GROUPS`, `groupTotals` in `form.ts`, a new `--sport-orienteering` token, and week rows and bar by group (design D9). Write tests first: Run and trail run together, Orienteering on its own, Other sports, Segments by group, Distance by sport, Sport without distance. Verify with vitest
- [x] 6.2 Recent weeks only: the picker has 5 entries and the previous arrow is disabled on the oldest (design D10). Write tests first: Oldest week reached, Week list length. Previous week by arrow, No week after the current one, Pick from the list and Close by keyboard stay green. Verify with vitest
- [x] 6.3 Calendar: 6 fixed rows, header with the arrows beside the month and Today on the right, today outlined in `--primary`, 8 px dots (design D8, D11). Write tests first: Back to today, Fixed number of weeks, Current month by default (the today flag). Next month stays green. Verify with vitest
- [x] 6.4 Level columns: a flex `.left` with the week card at `flex: 1`, and vertically centered sport markers (design D8, D13). Week change keeps height is `manual: dashboard / Level widget columns / Week change keeps height`, checked in 5.2. Verify with the frontend gates
- [x] 6.5 Last activity track thumbnail: `trackPath` in `streams.ts`, streams loaded for GPS sports, and a 96x64 svg on the card's right (design D12). Write tests first: Track thumbnail, No track (a non-GPS sport makes no streams request), `trackPath` keeps the aspect ratio and skips null samples. Verify with the frontend gates

## 7. Sport catalog split and icons (spec: sport-catalog / Built-in sport catalog, Ride kind and yoga mappings; dashboard / Sport icons)

- [x] 7.1 Migration 0010 with the new sports, the "Road ride" name and the guarded mapping updates (design D14). Bump the head revision in the migration tests. Write tests first: Ride kinds, Gravel ride after upgrade, User mapping kept, Override kept, Catalog available after first start. Verify with the backend gates
- [x] 7.2 `SportIcon.svelte` with the approved paths (source: /private/tmp/claude-501/s/656727642881/scratchpad/icons/index.html, object `I`; `road_ride` becomes key `ride`) and the icon on Last activity (design D15). Write tests first: Gravel icon on Last activity, Sport without icon. Verify with the frontend gates

## 8. Recovery (spec: training-data / Recovery summary API; dashboard / Recovery card, HRV status, Resting heart rate change color, Dashboard widget layout)

- [x] 8.1 `app/domain/recovery.py` and `GET /api/wellness/recovery` (design D16). Write tests first: Full summary, Too little data, Sleep from yesterday, No recent sleep. Verify with the backend gates
- [x] 8.2 `hrvStatus`, `rhrTone`, `Recovery.svelte` as the first card in `.left`, and the API client (design D16, D17). Write tests first: Recovery shown, Recovery without data, Low HRV, No baseline yet, Elevated resting heart rate, plus the DOM order Recovery, Last activity, week card, calendar. Verify with the frontend gates

## 9. Round 3 polish (spec: dashboard / Stable month header, Calendar day entries, Sleep score color, Current form)

- [x] 9.1 Fixed-width month label, icon next to a single calendar dot, `sleepTone` on the Recovery sleep score, and larger form tile numbers (design D18). Write tests first: Single entry shows its icon, Sleep score bands. Arrows stay in place is `manual: dashboard / Stable month header / Arrows stay in place`, checked in 5.2. Verify with the frontend gates

## 5. Integration check

- [x] 5.1 Run all backend and frontend gates and `npm run build`. Verify with the command output
- [ ] 5.2 Visual check in a browser on real data, at desktop width and at 390 px: Desktop widget columns, Phone viewport, Desktop tile column, calendar dots and links, Last activity link, week distance columns aligned, refit on resize. Verify by listing each manual scenario as checked in the group report

## Workflow follow-up

- Validate with `openspec validate dashboard-widgets --strict`, then archive and sync the `dashboard` and `training-load` specs.
