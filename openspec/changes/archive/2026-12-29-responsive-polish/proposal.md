# Proposal

## Why

After the shared parts are fixed, the screens themselves still waste or run out of space between a phone and a laptop: laps sit beside the zones instead of under the chart, texts overlap at some widths, Settings is uneven, and the weekly table leaves the screen at one year. Readiness and VO2 max are bare numbers without a sense of good or bad.

## What Changes

- **Activity page**: laps directly under the chart, zones after them (laps left and zones right on a wide screen); one column on an iPhone on its side; rows and chips that fit their card. A map that cannot start no longer takes the page down.
- **Activity tiles** and the Last activity card: values wrap as whole units; RPE and feel on the Activities page.
- **Dashboard**: 4 weeks instead of 6; readiness as a gauge, on Today too; "Hide finished" for goals.
- **Today**: weather icons.
- **Health**: Performance card with VO2 max gauges in Garmin's five ratings, and arrows for the change of VO2 max and race estimates over 14 days.
- **Athlete profile** (new): birth date and sex in Settings, stored locally, used only for the VO2 max rating.
- **Settings**: aligned rows of cards, sync sources named, tidier thresholds, Calendar and Claude in one layout.
- **Stats**: the group choice becomes an option list where the toggle does not fit; volume labels never crowd.
- **Planner** on a phone on its side: empty days take one line.
- A review of every page at the two phone sizes and the laptop size, with fixes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `activity-analysis`: order and layout of laps and zones, chips
- `activity-log`: activity tiles, map that cannot start
- `dashboard`: ranges, Recovery card, Last activity card
- `readiness`: gauge
- `daily-briefing`: weather icons
- `goals`: button for finished goals
- `health`: performance data, gauges, trends, card spacing
- `settings`: layout, thresholds, athlete profile, connection cards
- `intervals-sync`, `garmin-sync`: sources in the Sync card
- `stats`: group choice, volume labels
- `planner`: compact days on a phone
- `app-shell`: reference devices

## Impact

- Backend: `domain/performance.py`, `api/performance.py`, new `athlete_profile` table and `GET/PUT /athlete-profile`, migration `0024`. No new dependency.
- Frontend: most page components; new shared `Gauge`.
- Privacy: birth date and sex stay in the local database; they are left out of the MCP tools.
- Last of three changes; needs `mobile-foundations` (option lists, dialogs, touch) and `simplify-steps-and-check-in` (chips, migration order).
- Out of scope: `fix-database-locked` and `morning-push` from the roadmap.
