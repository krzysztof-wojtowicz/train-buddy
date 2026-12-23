# Design

## Context

See proposal.md for the motivation; requirements are in `specs/`. Relevant current state:

- Laps are normalized rows (`activity_lap`) read from the FIT file in `sync/store.py:_save_laps`, tracked by `activity.laps_status`; earlier activities are filled by a pending-work query in `sync/store.py`. The track thumbnail (`activity_track_thumb`) is the existing derived-data pattern for "computed from streams, filled for earlier activities".
- `domain/workout_steps.py` already has `Thresholds`, `pick_thresholds`, `zones`, `ZONE_IF`, `Segment(type, duration_s, intensity)` and `estimate()`. `ui/WorkoutProfile.svelte` draws `Segment[]` and knows nothing about plans.
- Plan fulfilment is decided on read by `domain/plan.py:match_day` per day; nothing about it is stored.
- GAP is computed in the frontend (`streams.ts`, Minetti 2002 polynomial, grade clamped to ±45 %).

## Goals / Non-Goals

**Goals:**
- One pure domain module for detection, classification, plan typing and match score, unit-tested with tables.
- Activity segments drawn by the unchanged `WorkoutProfile` component.

**Non-Goals:**
- Historical thresholds: every activity uses the athlete's current thresholds, as the estimate does.
- Editing segment boundaries, splitting or merging segments by hand.
- Detecting structure inside segments shorter than 60 s (30/30 micro-intervals become one block).
- Changing `done` / `modified` status or which activity fulfils which workout.

## Decisions

### D1. Derived table `activity_segment`, one row per segment and source
Columns: `activity_id`, `source` (`device` | `detected`), `idx`, `start_offset_s`, `duration_s`, `distance_m`, `avg_speed`, `avg_hr`, `avg_power`, `intensity`, `type` (the classified type). Device rows copy what they need from `activity_lap` plus intensity and type, so reads never join laps. A state column on `activity` (`segments_key`: detection version + thresholds fingerprint of the family) marks what the rows were computed with. Pending work = activities whose key differs from the current one; the existing fill loop picks them up after streams/laps, after an athlete settings sync and after an upgrade bumping `DETECT_VERSION`.
*Alternative:* computing on every read. Rejected: lists and week views would decode streams for every tile.

### D2. Pure module `app/domain/segments.py`
`signal(family, streams, th) -> list[float | None]` (IF per second), `detect(time, signal) -> list[Span]`, `classify(intensities) -> list[StepType]`, `plan_types(planned, n) -> list[StepType] | None`, `match(planned, done_device, done_detected) -> Match | None`. No I/O; store and API call it. Constants (`SMOOTH_S = 30`, `MIN_S = 60`, `MERGE_IF = 0.05`, `PAUSE_S = 10`, `EDGE_MAX_S = 1800`, `DETECT_VERSION`) live there.

### D3. Signal and intensity
- Ride family: power / FTP; run family: grade-adjusted speed / threshold speed (Minetti port of `streams.ts`, same clamp); otherwise or when missing: HR / LTHR; none of them: no intensity.
- A run with speed but no grade stream has no GAP, so it falls back to HR / LTHR.
- Device segment intensity uses the same signal averaged over the lap's time range of the streams; without streams it falls back to the lap averages (avg power, avg speed, avg HR).
- Zone = nearest `ZONE_IF` value, as `WorkoutProfile.zoneOf` does today.

### D4. Detection
Per-second resample on `time` (pauses over 10 s dropped), 30 s rolling median, zone quantization with hysteresis (a zone change counts after 30 s in the new zone), then two merge passes: segments under 60 s into the neighbour of nearest mean intensity, then neighbours within 0.05 IF. Averages (speed, HR, power, distance) are taken from the raw samples of each final span.

### D5. Types are layered on read: correction > plan > classified
Stored rows hold only the classified type. On read the API applies plan types to device segments when the activity fulfils a workout with the same expanded step count (D2 `plan_types`), then the user's corrections. A plan edit or a new match changes types immediately without recomputation, and derived rows never depend on user data.

### D6. Corrections in user table `segment_correction`
`(activity_id, source, idx) -> type`, cascade-deleted with the activity, listed in `db/README.md` user data tables. When recomputation changes detected boundaries (any `(start_offset_s, duration_s)` differs by more than 1 s), detected corrections of that activity are deleted in the same transaction; device corrections are kept while their lap index exists.
Endpoint: `PUT /activities/{id}/segments/{source}/{idx}` with `{"type": StepType | null}`; null clears.

### D7. API shape
- Detail: `segments: {device: SegmentOut[] | null, detected: SegmentOut[]}`, `plan_match: {score, approximate, workout_name} | null`. `laps` is dropped: device segments carry every lap column.
- List entries and week-view activity refs: `profile: Segment[]` (device, else detected, layered types), max one row per segment. Week-view fulfilling refs also get `plan_match`.
- The detail finds its workout by running `match_day` for the activity's local day, as the week view does.

### D8. Match score
As in the spec. Pairing tries device, then detected, for equal counts; else 100 equal parts of each side's own duration, with the time factor from total durations. Done intensity comes from the segments; planned from the estimate. Planned segments without duration are dropped before pairing.

### D9. `steady` step type
Added to `StepType` (backend `Literal`, frontend types, `steps.ts` LABEL, StepBuilder picker). New token `--step-steady` for the builder bar and the chip; in `WorkoutProfile` steady takes the zone color like interval. `workout_text` writes cue "Steady" without `intensity=` (unverified whether intervals.icu accepts a value for it; untyped is safe). No migration: stored JSON simply gains a valid value.

### D10. Frontend
- `LapsTable.svelte` becomes the laps card: `Segmented` Device/Detected, `WorkoutProfile` of the shown source, a type chip per row opening `OptionPicker` (six types + Auto), plan match in the heading. It owns the chosen source and passes segment starts to `ActivityChart`.
- `ActivityChart` gets `marks: number[]` (start offsets in s) and draws vertical lines; on the distance axis each mark maps through the distance stream at that time.
- `ActivityTile` (Activities list, Last activity) and `WeekActivityTile` render a small `WorkoutProfile` from `profile` (height 32 on `ActivityTile`, next to its 64 px track thumbnail; 16 on `WeekActivityTile`); `WeekActivityTile` shows the match after the check icon.
- Dashboard: `MonthCalendar` drops the icon and links every non-empty day to `/planner?week=<monday>` (the planner already reads `week`); the week card reuses the totals markup of `WeekHeader` through a small shared `ui/Totals.svelte`.

## Risks / Trade-offs

- [Detection misreads hilly runs or erratic outdoor rides] -> GAP for runs, HR fallback, user corrections; bump `DETECT_VERSION` to recompute after tuning.
- [Upgrade recomputes every activity, decoding all streams] -> runs in the existing background fill loop in batches, as laps and thumbnails do; lists show an empty profile until done.
- [Current thresholds rewrite old intensities after an FTP change] -> accepted (non-goal); the same holds for estimates today.
- [A detection version bump drops detected corrections] -> only when boundaries actually move; device corrections are kept.
- [`profile` grows list payloads] -> a few numbers per segment; device laps of very long activities (e.g. 100 auto-laps) are still small.

## Migration Plan

One Alembic migration: `activity_segment` (derived), `segment_correction` (user data), `activity.segments_key` (NULL = pending). On startup the fill loop computes segments for all activities without contacting the source. Rollback: downgrade drops the tables and the column; nothing else depends on them.
