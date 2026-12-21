# Proposal

## Why

The Activities screens are still the first-pass scaffolding: a bare list with one sport `<select>`, and a detail page that shows a flat value list, an always-open feedback form, a thin map line and one small chart per channel. intervals.icu already gives us much more (device, zones, running dynamics, laps in the original FIT file) that the athlete cannot see. This change turns both screens into the main place to browse and review training, built from the shared design system.

## What Changes

- Activity list API gains filters: case-insensitive name search, a local date range, and a sport **or** a whole sport family. Hidden activities are never listed.
- Activity list entries carry a simplified track thumbnail computed by the backend (derived data), so the list and the Dashboard no longer download full streams for thumbnails.
- Activities screen becomes a list of tiles (sport marker and icon, name, date, distance, duration, load, track thumbnail) with a filter bar: name search, custom date-range picker, custom single-choice sport picker grouped by family where a family header selects the whole family. Filters live in the URL.
- **BREAKING** The "no feedback" marker is removed, together with `has_feedback` in the list and detail API and the "Feedback marks the activity as reviewed" requirement.
- Activity detail screen is reorganized: header with sport marker and icon, local date and recording device above the title, edit button on the right. Left column: key summary values, RPE and feel (feel as a colored face), comment. Right column: map with a smoothed, thicker track in the sport color.
- Editing (sport, RPE, feel, comment) and deleting appear only in edit mode. Delete hides the activity locally: it disappears from every screen and from training load, and syncing never brings it back.
- One combined chart for heart rate (red), speed or pace (blue), power and elevation (green), over moving time or distance (animated segmented toggle), with per-metric toggles. Heart rate and speed/pace are on by default. Metrics the recording lacks are not offered.
- Heart-rate zones and power zones (and pace zones when present) as bar charts, plus a laps table read from the original FIT file.
- Small charts for GAP, cadence and running dynamics (ground contact time and balance, vertical oscillation, vertical ratio, step length), each with its average. Only channels the recording has are shown. All charts share one cursor with the map.
- Sync downloads the additional stream channels (running dynamics and what GAP needs) and downloads existing streams again once so history gets them too.
- Detail API exposes the device, zone times and laps.
- Round 2 (after the first UI review): the user can rename an activity in edit mode (a name override kept as user data, used everywhere the name is shown or searched). The filter bar keeps date and sport on one row. The detail header separates date and device with a dot, load becomes a summary value, summary values show a label above the value, RPE is colored by effort and source values are no longer marked. Chart section, zones and laps are separated more clearly. Per-metric charts get their own colors, running dynamics are drawn as dots colored by Garmin Connect quality bands, "Step length" becomes "Stride length" and running dynamics are shown for run-family sports only. The bottom navigation stays above the charts.

## Capabilities

### New Capabilities
- `activity-analysis`: the detailed analysis section of an activity: combined stream chart, zones, laps and per-metric charts (GAP, cadence, running dynamics), and the APIs that serve zones and laps.

### Modified Capabilities
- `activity-log`: list filters (name, date range, sport family), track thumbnails, tile list, removal of the feedback marker, the reorganized detail screen with device, edit mode and the smoothed map, hiding an activity, and the old per-channel charts replaced by `activity-analysis`.
- `activity-feedback`: remove "Feedback marks the activity as reviewed"; feedback is edited through the detail screen's edit mode and feel is shown as a colored face.
- `training-data`: more stream channels stored (running dynamics, grade), laps extracted from the original FIT file, and the recording device kept per activity.
- `intervals-sync`: request the extra stream channels and download existing streams again once when the channel set grows.
- `training-load`: hidden activities do not count toward daily load and weekly totals.
- `app-shell`: the navigation stays above page content, charts included.

## Impact

- Backend: `app/api/activities.py` (filters, thumbnails, device, zones, laps, hide and name endpoints), `app/api/load.py` (exclude hidden), `app/domain/training.py` (normalizers for device, zones, laps), `app/integrations/intervals.py` (`STREAM_TYPES`), `app/sync/` (stream refresh, lap extraction, thumbnails on store and rebuild), Alembic migrations (0011: hidden flag, laps table, thumbnail table, stream channel set marker; 0012: name override).
- New dependency: a FIT decoder (`fitdecode`) for laps; a FIT encoder for test fixtures as a dev dependency.
- New recorded fixture: streams of a Garmin run with all requested channels.
- Frontend: `routes/activities/+page.svelte`, `routes/activities/[id]/+page.svelte`, `lib/ActivityMap.svelte`, `lib/StreamCharts.svelte` (replaced), `lib/streams.ts`, `lib/LastActivity.svelte` and the Dashboard (thumbnail from the API), new shared components in `lib/ui/` (sport picker, date-range picker, activity tile, feel face, device icon), new chart color tokens in `tokens.css`.
