# Proposal

## Why

Settings is the last screen from before the redesign: a plain heading and a bullet list of sync lines, with none of the cards, figures and status colors the other screens use. The navigation is also about to change: Stats and Health become main destinations, and Settings, opened rarely, should no longer take a place in the bar.

## What Changes

- Navigation order becomes Dashboard, Planner, Activities. Settings leaves the sidebar and the bottom bar (Stats and Health are added by `stats-page` and `health-page`).
- A gear icon button next to the Dashboard title opens Settings.
- Settings is rebuilt from shared cards:
  - **Sync**: a status line with a colored state (Up to date, Syncing, Error, Not configured), last sync time, backfill progress, stored counts and "Sync now".
  - **Thresholds**: per sport family (Ride, Run, Swim), the FTP, LTHR and threshold pace with their zone bounds, read-only and marked as coming from intervals.icu.
- Settings uses skeleton placeholders from `loading-skeletons` while it loads.

## Capabilities

### New Capabilities
- `settings`: the Settings screen layout and its read-only thresholds card.

### Modified Capabilities
- `app-shell`: top-level navigation order, Settings removed from the bar.
- `dashboard`: gear button to Settings in the Dashboard header.
- `intervals-sync`: the Settings sync view becomes a status card.

## Impact

- Frontend: `routes/+layout.svelte` (links), `routes/+page.svelte` (header), `routes/settings/+page.svelte` (rewritten), `lib/api.ts` (`syncLines` replaced by a status summary).
- Backend: none. Thresholds come from the existing `GET /plan/zones?sport_key=`.
- Depends on `loading-skeletons` (Skeleton primitive).
