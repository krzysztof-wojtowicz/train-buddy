# Design

## Context

`routes/settings/+page.svelte` polls `GET /sync/status` every 5 s and prints `syncLines(status)` as a `<ul>`. `GET /plan/zones?sport_key=` already returns the family thresholds (`ftp`, `lthr`, `threshold_pace`) and zone bounds the planner uses, read from the stored athlete settings with the activity fallback. `lib/steps.ts` formats zones (`zoneLabel`) and paces. The navigation lives in `routes/+layout.svelte` as a `links` array.

## Goals / Non-Goals

**Goals:**
- Settings looks like the rest of the app (Card, Num, tokens, status colors) with no new backend code.

**Non-Goals:**
- No editable settings, no sport-mapping editor, no About or version card.
- Stats and Health links are not added here: each page's change adds its own link.

## Decisions

### D1. Navigation
`links` becomes Dashboard, Planner, Activities. The Settings route stays. `active()` matches nothing on `/settings`. The `settings` gear icon stays in `Icon.svelte` for the Dashboard button.

### D2. Gear button in the Dashboard header
An `<a href="/settings" aria-label="Settings" class="icon-link">` with `Icon name="settings"`, placed in the header right after the `h1` and outside the `{#if ready && !empty}` branch. It is a link, not a `Button`, because it navigates. It takes the muted color, the text color on hover and the focus outline of the buttons, and is vertically centered with the title (icon rule in docs/engineering.md).

### D3. Sync summary as data, not lines
`syncLines()` is replaced by `syncSummary(status)` in `lib/api.ts`, returning `{ state: 'ok' | 'running' | 'error' | 'unconfigured', lastSync, backfill: {oldest, pending} | null, error: {text, at} | null, activities, wellness, authFailed }`. Its rules are the existing ones: the error is shown when it is newer than the last success, and an auth failure counts as an error. The card renders a dot (`--success`, `--accent`, `--danger`, `--muted`), the state label, and muted label/value pairs in the summary-value style of the activity detail. Polling stays at 5 s. `syncSummary` is a pure function with unit tests.
*Alternative:* keep `syncLines` and style the list. Rejected: colors and figures need structured values.

### D4. Thresholds card from `/plan/zones`
On mount, three calls, `getZones('ride')`, `getZones('run')` and `getZones('swim')`, in parallel. A family is shown when any of its values or zones is present. Each row has the family name with its sport icon in the family color, then FTP, LTHR and threshold pace as `Num` values, and below that the zone bounds of the zone kind the family trains by (power for Ride, HR for Run, pace for Swim) as compact `Z1 <bounds>` chips, formatted with the existing `zoneLabel`. A footer line reads "From intervals.icu. Edit thresholds there."

### D5. Layout and loading
`.cards` grid: one column, two from 768 px (`--space-4` gap). Before the first response each card shows `Skeleton` lines (design D3 of `loading-skeletons`). A failed status shows the existing "Backend unreachable" message in the Sync card, and a failed zones request shows "Could not load thresholds" in its own card.

## Risks / Trade-offs

- [Three zones requests per open] → negligible on a local server, and no new endpoint is needed.
- [Tests and specs referencing "Settings uses a gear icon" in the navigation] → retagged to the new scenarios in task 1.1.
