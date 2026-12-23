# Proposal

## Why

The Dashboard answers "how am I today", and the Planner answers "what is this week". Nothing answers "how has my training gone over the last months": volume per sport, time in heart-rate zones week by week, how closely the plan was followed, and how the thresholds moved. The athlete kept this in a spreadsheet (weekly rows with time, km, ascent and zone times per sport). The app holds all of it already and can make it interactive.

## What Changes

- A new **Stats** screen at `/stats`, a navigation destination after Activities, with a page-wide range (12 weeks by default, 6 months, 1 year, or a custom range). It has four sections:
  - **Thresholds**: FTP, eFTP (from the wellness sport info), LTHR and threshold pace, each as a card with the latest value, its change over the range and a trend line.
  - **Sport split**: the share of training time per sport group, with time, distance and sessions.
  - **Weekly volume**: stacked bars per week by sport group, switchable between time, distance and load.
  - **Weekly table**: one row per week with time, sessions, average feel, plan compliance and the chosen sport group's time, share, distance, ascent and heart-rate zone times as heat-tinted cells. A compact zone bar replaces the zone columns on a phone. A row opens that week in the Planner.
- Backend endpoints `GET /stats/weeks` and `GET /stats/thresholds` aggregate stored activities, workouts and wellness. No new sync and no migration.
- Skeleton placeholders while loading (from `loading-skeletons`).

## Capabilities

### New Capabilities
- `stats`: the training statistics API and the Stats screen.

### Modified Capabilities
- `app-shell`: Stats added to the navigation after Activities.

## Impact

- Backend: new `api/stats.py` router and a pure `domain/stats.py` (weekly aggregation, zone sums, threshold series). It reuses `activity_rows`, the sport groups' rule, `zones_from_payload` and the planner's `weeks()` for compliance.
- Frontend: `routes/stats/+page.svelte`, small components for the sections, `lib/api.ts` client, a nav link and a `stats` icon. It reuses `Card`, `Segmented`, `DateRangePicker`, `WellnessChart`, `Num`, the week groups from `lib/form.ts` and the zone tokens.
- Depends on `loading-skeletons` and `settings-rework` (navigation order).
