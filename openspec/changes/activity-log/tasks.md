# Tasks

## 1. Data model: source values, annotation, effective sport (spec: training-data, activity-feedback)

- [x] 1.1 Manual (user): open one activity in the intervals.icu UI whose `feel` is set (fixture activities carry feel 3 and 4) and confirm which end of the 1-5 scale means "strong"/"good". Record the answer in design D3 (keep `6 - feel` or change it to the identity). Verify: D3 states the confirmed direction. Done: confirmed on a real activity that Good is stored as 2, so `6 - feel` (migration 0006 recomputes stored values)
- [x] 1.2 Extend `activity_from_payload` with `source_rpe` (from `icu_rpe`) and `source_feel` (from `feel`, converted per D3); non-integer or out-of-range values become `None`. Verify with unit tests named after the scenarios Source RPE and feel stored and Source values absent, plus a parametrized range table (0, 11, 2.5, null)
- [x] 1.3 Add migration 0005 (design D1, D3): nullable `activity.source_rpe` and `activity.source_feel` with a `json_extract` backfill from `raw_json` using the same range rule, and the `activity_annotation` table (PK/FK `activity_id` ON DELETE CASCADE, `rpe`, `feel`, `comment`, `feedback_saved_at`, `sport_key` FK `sport.key`). Add the ORM model and the `Activity.annotation` relationship (`passive_deletes=True`). Verify with pytest: a fresh DB is at the new head, the backfill fills both columns for an activity inserted at revision 0004, and deleting an activity removes its annotation
- [x] 1.4 Make `Activity.sport_key` return the override when set, add `Activity.mapped_sport_key`, and add `set_sport_override(session, activity_id, sport_key | None)` in `app/domain/feedback.py` (KeyError for an unknown sport; clearing keeps the row). Verify with pytest: Override takes precedence over the mapping, Mapping change applies to stored activities (only non-overridden ones), Type changed at the source (poll replaces the activity, override and new external type both kept), Rebuild keeps override

## 2. Feedback domain and write API (spec: activity-feedback, activity-log)

- [x] 2.1 Implement the pure `effective_feedback(annotation, source_rpe, source_feel)` (design D4). Verify with parametrized unit tests: Only the source has a value, User value wins, Clearing falls back to the source, No value anywhere, Source values only (has_feedback false), Empty feedback saved (has_feedback true)
- [x] 2.2 Move `get_session`/`SessionDep` to `app/api/deps.py`, create `app/api/activities.py` with `GET /api/activities/{id}` (detail per design D5) and register the router before the API catch-all. Verify with API tests: Activity found, Activity not found (404 JSON), and that existing sports API tests still pass
- [x] 2.3 Add `PUT /api/activities/{id}/feedback` (rpe 1-10, feel 1-5, comment <= 2000, empty comment -> null, sets `feedback_saved_at`). Verify with API tests: Save full feedback, Save again replaces, Out-of-range value rejected (stored feedback unchanged), Feedback for unknown activity, Save makes no source request (app built with a mock transport that fails on any request), and Activity edited at the source / Rebuild from raw / Activity deleted at the source for feedback
- [x] 2.4 Add `PUT /api/activities/{id}/sport` (`sport_key` or null). Verify with API tests: Set override through the API, Clear override through the API, Unknown sport rejected (activity unchanged), 404 for unknown activity

## 3. Read API: list and streams (spec: activity-log)

- [x] 3.1 Add `GET /api/activities` with `offset`, `limit` (1-200, default 50), `sport` filter on the effective sport via `coalesce` over outer joins, `has_more` and `has_feedback` per item (design D5). Verify with API tests: Newest first in pages, Next page, Page size too large, Filter by sport, Filter respects overrides, Unknown sport in filter
- [x] 3.2 Add `GET /api/activities/{id}/streams` (only present channels, NaN -> null, 404 without a stream row) and `GZipMiddleware(minimum_size=1000)` in `create_app`. Verify with API tests built on the recorded stream fixtures: Streams of a GPS ride, Missing samples, Activity without streams (both no recording and pending), and a response with `Accept-Encoding: gzip` comes back gzip-encoded

## 4. Activities list screen (spec: activity-log)

- [x] 4.1 Add `listActivities`, `getActivity`, `getStreams`, `saveFeedback`, `setSport`, `listSports` and their types to `src/lib/api.ts`, and `formatDuration`, `formatLocalStart` to `src/lib/locale.ts` (local time from UTC + stored offset, independent of the browser time zone). Verify with vitest: request URLs and bodies for each client function, `formatLocalStart` gives the same output under two different `TZ` values, `formatDuration` table (59 s, 1 h 5 min, 10 h)
- [x] 4.2 Replace the Activities placeholder with the list (design D6): entries with local date and time, name, sport name, distance and duration linking to `/activities/{id}`, "no feedback" marker, sport filter mirrored in `?sport=`, `IntersectionObserver` sentinel loading the next page with dedup by ID, empty state linking to Settings; tokens-only styling. Verify with vitest page tests (fetch and `IntersectionObserver` stubbed): Browse the list, Load more, Filter on screen, Missing feedback marked, No activities, Open detail (entry links to the detail route)

## 5. Activity detail screen: summary, sport, feedback (spec: activity-log, activity-feedback)

- [x] 5.1 Add `src/routes/activities/[id]/+page.svelte` with the header (name, local start, sport selector with "overridden" state and reset), summary values in metric units with pace for the run family and speed otherwise, and the note shown when details are pending or absent. Verify with vitest page tests: Open detail, Pace for running sports, Change sport on screen (PUT sent, overridden state and reset shown without reload), Details not downloaded yet; manual: Deep link to detail (reload on the dev stack)
- [x] 5.2 Add the feedback form (RPE 1-10 and feel 1-5 button groups, comment, Save as the only primary button, source values labelled "from intervals.icu"). Verify with vitest page tests: Prefilled from the source, Save on screen (PUT body, form shows the user's values; the list marker part is covered by 4.2's has_feedback rendering)

## 6. Map and synchronized charts (spec: activity-log)

- [x] 6.1 Add `maplibre-gl` and `uplot` to the frontend dependencies and confirm the OpenFreeMap `dark` style URL loads (fallback `fiord`, design D7). Verify: `npm install` succeeds, `npm run build` succeeds, and the style URL answers 200 when opened in the browser
- [x] 6.2 Implement `src/lib/streams.ts` (design D6): `chartSeries` (channels present, pace for the run family with samples below 1.2 m/s dropped, speed in km/h otherwise), `trackCoords` (null samples skipped, bounds), `positionAt`. Verify with vitest unit tests: Charts of available channels (heart rate and power present, no cadence chart), pace conversion, null handling, bounds, `positionAt` for a gap returns null
- [x] 6.3 Implement `ActivityMap.svelte` (track line, fit to bounds, cursor marker, attribution kept, colours from tokens) and `StreamCharts.svelte` (one uPlot per series, shared `cursor.sync`, `setCursor` emits the index, `ResizeObserver`), loaded by dynamic import from the detail page; the page passes the cursor index through `positionAt` to the map. Verify with vitest page tests that mock both components: Activity with GPS (map receives the track), Activity without GPS (no map, charts and summary still shown); `npm run build` shows maplibre in a separate chunk not imported by the list route
- [x] 6.4 Cut paused periods out of the chart time axis in `chartSeries` (design D8: steps longer than 10 s advance x by 1 s). Verify with a vitest unit test named Paused periods cut out, and in the browser on a paused real activity

## 7. Real data check (integration)

- [x] 7.1 Manual: run the dev stack against the synced database and walk through the list and several activities (outdoor run with GPS, indoor ride, padel, an orienteering run). Verify the manual scenarios Activity with GPS (track fitted), Hover synchronizes map (desktop hover and phone touch), Deep link to detail; override one orienteering run and check it under the Orienteering filter; note whether long activities chart smoothly on a phone (design Open Questions). Done on desktop 2026-12-20 (map, hover sync, deep link, paused periods); the phone checks (touch on charts, chart smoothness on long activities) move to `server-deployment`, where the app is first reachable from the phone over HTTPS
- [x] 7.2 Run all quality gates from CLAUDE.md and `grep -rn "spec: activity-log\|spec: activity-feedback\|spec: training-data" backend/tests frontend/src` to confirm every scenario in this change's specs has a test or is listed as manual. Verify: all gates pass and the traceability list is complete

## Workflow follow-up

- Sync the delta specs and archive the change after review.
- In `server-deployment`: check touch on the charts (Hover synchronizes map) and chart smoothness of long activities on the phone.
