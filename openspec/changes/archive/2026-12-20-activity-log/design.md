# Design

## Context

See proposal.md (Why) and the specs `activity-log`, `activity-feedback` and `training-data`. Current state after `intervals-sync`:

- `app/domain/training.py`: `Activity` (PK = source ID, FK (`source`, `external_type`) -> `sport_mapping`), `ActivityStream` (one row, one zlib BLOB per channel, NaN for missing samples), `activity_from_payload`, `decode_channel`. `Activity.sport_key` is a property read through the `mapping` relationship.
- `app/sync/store.py`: `upsert_activity` overwrites every normalized column from the payload; `rebuild_normalized` reruns the normalizers over `raw_json` and the raw streams; `delete_activity` deletes the row (stream cascades) and raw files.
- `app/api/sports.py` holds `get_session`/`SessionDep` (one transaction per request) and the sport and mapping endpoints.
- Frontend: SvelteKit SPA with `fallback: 'index.html'` (dynamic routes work), typed client `src/lib/api.ts`, `src/lib/locale.ts` with distance/pace/speed formatters, page tests mount components in happy-dom with `fetch` stubbed. The service worker ignores cross-origin and `/api/` requests.
- The recorded fixture `tests/fixtures/intervals/activities.json` carries `icu_rpe` (1-10) and `feel` (1-5 or null).

## Goals / Non-Goals

**Goals:**
- User-entered data lives apart from normalized data, so import, poll and rebuild cannot touch it by construction.
- The effective sport is computed in one place and is usable both in Python and in SQL (for the list filter).
- Map and chart libraries load only on the detail screen.

**Non-Goals:**
- Stream downsampling or a separate low-resolution stream.
- Distance as chart x-axis, zooming, lap markers.
- Offline access to activity data (the service worker keeps ignoring `/api/`).

## Decisions

### D1. One user-data table: `activity_annotation`
Columns: `activity_id` (PK, FK `activity.id` ON DELETE CASCADE), `rpe` (int, null), `feel` (int, null), `comment` (text, null), `feedback_saved_at` (UTC, null), `sport_key` (FK `sport.key`, null). A row exists once the user saved feedback or set an override. "Has feedback" means `feedback_saved_at IS NOT NULL`, so an override alone does not count as feedback and saving empty feedback does (spec: Feedback marks the activity as reviewed).
Import, poll and rebuild only write `activity` and `activity_stream`, so the annotation survives them without extra code; deleting an activity cascades (specs: Feedback survives source updates, Sport override survives source updates). The ORM relationship uses `passive_deletes=True` so the database cascade does the work.
*Alternatives:* feedback columns on `activity` (would mix user data into a normalized table that `upsert_activity` and `rebuild_normalized` overwrite, breaking the layering rule in `app/db/README.md`); two tables for feedback and override (two joins for one screen, no benefit).

### D2. Effective sport
`Activity.sport_key` becomes `annotation.sport_key` when set, else `mapping.sport_key`; `Activity.mapped_sport_key` keeps the mapping value. The list filter uses the SQL equivalent `coalesce(activity_annotation.sport_key, sport_mapping.sport_key)` over an outer join. Setting or clearing the override is `set_sport_override(session, activity_id, sport_key | None)` in `app/domain/feedback.py`; it raises `KeyError` for an unknown sport, like `set_mapping`. Clearing leaves the row (feedback may live there) with `sport_key = NULL`.

### D3. Source RPE and feel on `activity`
New nullable columns `source_rpe` and `source_feel`, filled by `activity_from_payload` from `icu_rpe` and `feel`. They are normalized data (rebuildable from `raw_json`), so they belong on `activity`, not in the annotation.
Scale: the intervals.icu UI labels feel Strong, Good, Normal, Poor, Weak without numbers. Confirmed on a real activity (2026-12-20): "Good" is stored as `feel: 2`, so intervals.icu runs 1 = strong ... 5 = weak, the reverse of ours, and `source_feel = 6 - feel`. Migration 0005 first backfilled without the conversion; 0006 recomputes `source_feel` from `raw_json` with it. Values that are not whole numbers in range become `None` (a bad source value must not break sync, and the raw payload keeps it).
The migration backfills existing rows with SQL (`json_extract` on `raw_json`, same range rule), so no resync is needed and the migration does not import app code.

### D4. Effective feedback is a pure function
`effective_feedback(annotation | None, source_rpe, source_feel) -> FeedbackOut` in `app/domain/feedback.py` returns for RPE and feel a value and an origin (`user` | `source` | `null`), plus `comment` and `has_feedback`. A user value wins; a missing user value falls back to the source value, including after the user cleared it (spec: Clearing falls back to the source). Unit-tested as a table.

### D5. API (`app/api/activities.py`)
- `GET /api/activities?sport=&offset=0&limit=50` -> `{items: [ActivitySummary], has_more}`. Order `start_time DESC, id DESC`. `limit` 1-200 (422 otherwise); `has_more` from fetching `limit + 1`. An unknown `sport` is 422. Offset paging is enough for a few thousand rows and keeps the client trivial.
- `GET /api/activities/{id}` -> summary values, `sport_key`, `mapped_sport_key`, `sport_overridden`, `detail_status`, `has_streams`, `feedback` (D4).
- `GET /api/activities/{id}/streams` -> `{sample_count, channels: {name: [number | null]}}`, only present channels, NaN -> `null`. 404 when no stream row exists.
- `PUT /api/activities/{id}/feedback` body `{rpe: int 1-10 | null, feel: int 1-5 | null, comment: str <= 2000 | null}` -> the detail. Replaces all three fields and sets `feedback_saved_at`. An empty comment is stored as `null`.
- `PUT /api/activities/{id}/sport` body `{sport_key: str | null}` -> the detail; `null` clears.
404 for unknown activity IDs on every route. `SessionDep` moves from `app/api/sports.py` to a small `app/api/deps.py` so both routers share it. No intervals.icu client is reachable from this router (spec: Feedback is never written to the source).
`GZipMiddleware(minimum_size=1000)` is added in `create_app`: stream responses are about 1 MB of JSON for a long ride and compress well, which matters on a phone over the VPN.

### D6. Frontend structure
- `src/lib/api.ts`: `listActivities`, `getActivity`, `getStreams`, `saveFeedback`, `setSport`, `listSports`, with their types.
- `src/lib/locale.ts`: `formatDuration(s)` and `formatLocalStart(iso, utcOffsetS)`; the latter shows the activity's own local time (UTC + stored offset, formatted with `timeZone: 'UTC'`), independent of the browser's time zone.
- `src/lib/streams.ts` (pure, vitest): `chartSeries(streams, family)` picks the charts to draw (heart rate, power, speed or pace for the run family, altitude, cadence), converts units and drops pace samples below 1.2 m/s (about 14 min/km, walking or standing); `trackCoords(streams)` returns `[lng, lat]` pairs without null samples plus the bounds; `positionAt(streams, index)` returns the coordinate for a chart cursor index or `null`.
- `/activities` (list): sport filter (a `<select>` filled from `/api/sports`, mirrored in the `?sport=` query so back navigation keeps it), entries link to `/activities/{id}`, a sentinel at the end observed by `IntersectionObserver` loads the next page. Empty state links to Settings.
- `/activities/[id]` (detail): header with the sport selector (D2) and a reset action when overridden, summary values, feedback form (RPE 1-10 and feel 1-5 as button groups, comment textarea, Save as the only primary button; source values shown with a "from intervals.icu" label), then map and charts when `has_streams`, else a note depending on `detail_status`.
- `src/lib/ActivityMap.svelte` and `src/lib/StreamCharts.svelte` are loaded with dynamic `import()` from the detail page, so `maplibre-gl` and `uplot` stay out of the list bundle.

### D7. Map: MapLibre GL over OpenFreeMap
Style URL `https://tiles.openfreemap.org/styles/dark` (no API key; confirmed to load in task 6.1, `fiord` is the fallback dark style). The track is one GeoJSON line source, the map fits its bounds with padding, and a circle source holds the cursor marker. The default attribution control stays (OpenStreetMap/OpenFreeMap licence). The track colour comes from a token read with `getComputedStyle`, keeping colours in `tokens.css`. Only tile requests leave the browser; coordinates never do.

### D8. Charts: uPlot with a shared cursor
One small uPlot instance per series from `chartSeries`, all sharing x = recorded seconds (`time` channel, or the sample index when absent; a step longer than 10 s is a pause and advances x by 1 s, so the axis shows moving time while smart-recording gaps of a few seconds stay as they are) and one `cursor.sync` key, so hovering one chart moves the cursor in all of them (spec: Hover synchronizes map). A `setCursor` hook emits the sample index; the detail page passes it to `positionAt` and the map moves its marker. Touch works through uPlot's pointer events. Charts resize with their container via `ResizeObserver`.
*Alternatives:* one multi-axis chart (unreadable with 5 series on a phone); Chart.js (slower on 10k+ points, bigger).

### D9. Testing the visual parts
happy-dom has no WebGL or canvas, so `maplibre-gl` and `uplot` are not exercised in vitest. Page tests mock the two components (`vi.mock`) and assert what they receive; the data logic they depend on lives in `src/lib/streams.ts` and is unit-tested. The rendered map, chart drawing and hover synchronization are checked manually in the browser against real data (manual scenarios, task group 7).

## Risks / Trade-offs

- [OpenFreeMap is a free public service with no SLA] → If it is down, the map has no basemap but the track line and marker still draw; switching to self-hosted Protomaps later changes only the style URL.
- [Large stream payloads on long activities] → gzip (D5). Downsampling is deferred until it is measured to be a problem.
- [maplibre-gl bundle size (~800 kB)] → Loaded only on the detail screen through dynamic import (D6).
- [Feedback is deleted when intervals.icu deletes the activity] → Consistent with intervals.icu being the source of truth; only the 30-day poll window can trigger deletion, so old feedback is never at risk from a poll.
- [Offset paging shifts when a new activity arrives while scrolling] → At worst one entry is shown twice; the list deduplicates by ID.

## Migration Plan

Migration 0005 is additive: two nullable columns on `activity` with a SQL backfill from `raw_json`, and the new `activity_annotation` table. Migration 0006 recomputes `source_feel` with the confirmed inverted scale (D3). Rollback: restore the data directory backup and check out the previous version.

## Open Questions

- Whether long activities need server-side downsampling for smooth charts on a phone. Smooth on desktop; checked on the phone in `server-deployment`, deferred unless it is visibly slow.
