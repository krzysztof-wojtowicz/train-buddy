# Design

## Context

See proposal.md for the motivation and the specs for the required behavior. Relevant current state:

- `activity` holds normalized summaries; the verbatim intervals.icu payload is in `raw_json`. The payload carries `icu_training_load` plus the per-input loads `power_load`, `pace_load` and `hr_load` (recorded fixtures: a VirtualRide with load 22, power 22, HR 23; runs with load equal to `hr_load`; no `icu_training_load_data` detail worth using). History listing stores summaries for the whole history, so every activity has its load even before its details are downloaded.
- Feedback: `activity_annotation.rpe` (user) and `activity.source_rpe`; `effective_feedback` in `app/domain/feedback.py` already picks user over source.
- Effective sport: `Activity.sport_key` (override, else mapping); SQL form `coalesce(activity_annotation.sport_key, sport_mapping.sport_key)` is used by the list filter.
- Local day of an activity: `start_time + utc_offset_s`. Wellness rows are keyed by calendar date.
- `PUT /api/activities/{id}/feedback` already returns the full detail, so the detail screen gets the new load from that response.
- No derived table exists yet. The data-store scenario "Full recompute matches incremental result" has never had a test.

## Goals / Non-Goals

**Goals:**
- One pure module owns every load rule (activity load, daily series, weekly totals) and is tested on its own.
- Nothing to invalidate: every read reflects current activities, feedback and overrides.

**Non-Goals:**
- A derived table or cache for the series (see D3).
- Server-side "today": the client sends the dates.
- Changing sync or the intervals.icu adapter.

## Decisions

### D1. Source load as two normalized columns
Migration `0007` adds `activity.source_load` (REAL, nullable) and `activity.source_load_method` (TEXT, nullable: `power`, `pace`, `hr`, `source`). `activity_from_payload` fills them: `source_load = icu_training_load` when it is a number; the method is the first of `power_load`, `pace_load`, `hr_load` equal to it, else `source`; both `None` when there is no number. The value is stored as delivered, including 0; "above zero" is a load rule (D2), not a storage rule.
The migration backfills both columns from `raw_json` with one SQL `UPDATE` using `json_type`/`json_extract` and a `CASE`, the same way `0006` did. Rebuild from raw reruns the normalizer, so it needs no change.
*Alternatives:* read `raw_json` on every load request (parses thousands of JSON blobs per Dashboard view); store only the value and guess the method later (the method needs the other loads, which are only in the payload).

### D2. Pure load rules in `app/domain/load.py`
- `activity_load(source_load, source_method, rpe, moving_s, elapsed_s) -> (int, Method)`: source load > 0 wins (rounded); else `round(minutes * rpe / 6)` with `minutes = (moving_s or elapsed_s) / 60` when both RPE and a duration exist, method `rpe`; else `(0, "none")`. `SRPE_DIVISOR = 6` is a named constant: 60 min at RPE 6 equals 60, so an easy-to-moderate hour lands near an HR-based load of the same session.
- `daily_series(day_loads, start, end) -> list[Day]`: `day_loads` maps local date to summed load. Iterates every day from the earlier of the first loaded day and `start` to `end`, applying `ctl += (load - ctl) / 42`, `atl += (load - atl) / 7`, `tsb = ctl - atl`, and returns only `start..end`. About 9,500 days for history back to 2000: a plain loop, no numpy/pandas.
- `weekly_totals(rows, until, count) -> list[Week]`: Monday-based weeks, newest first, per-sport moving time and load sorted by load descending; empty weeks included.
- `local_day(start_time, utc_offset_s) -> date`.
Values in API responses are rounded to 2 decimals at the API edge; the domain keeps floats.
*Alternatives:* exponential constants `1 - e^(-1/42)` (intervals.icu style, differs by ~1%); the simple form is the one stated in the spec and easy to verify by hand.

### D3. Computed on read, nothing stored
`app/api/load.py` runs one query over all activities: `start_time`, `utc_offset_s`, `source_load`, `source_load_method`, `moving_time_s`, `elapsed_time_s`, `source_rpe`, annotation `rpe` and the effective sport via the coalesce join. It applies `activity_load` per row and passes the result to the pure functions. Thousands of rows and one loop per request stay well under 100 ms on the server; this is checked in task 2 with a generated 5,000-activity database.
Measured on the Mac (5,000 activities over 20 years, `TestClient`): `daily` for 365 days 22 ms warm (46 ms first call), `weeks` 19 ms.
This satisfies "Loads always current" with no hooks in sync, feedback or override code. For data-store's "Full recompute matches incremental result", the testable form is: the series requested for a window equals the same days taken from the series of the full history range.
*Alternatives:* a `daily_load` table updated after sync and feedback saves (invalidation points in three places, more code, no measurable benefit at this size). If a measurement ever shows otherwise, a table can be added behind the same pure functions.

### D4. API
Router `app/api/load.py`:
- `GET /api/load/daily?start=YYYY-MM-DD&end=YYYY-MM-DD` -> `[{date, load, ctl, atl, tsb, hrv, resting_hr, sleep_s}]`. `start > end` or more than 400 days -> 422. Wellness comes from `wellness_daily` for the same range (left-joined in Python by date).
- `GET /api/load/weeks?until=YYYY-MM-DD&count=8` -> `[{week_start, moving_time_s, load, sports: [{sport_key, moving_time_s, load}]}]`, `count` 1-52.
`start`/`end` instead of `from`/`to` because `from` is a Python keyword.
Activity endpoints: `ActivitySummary` and `ActivityDetail` gain `load: int` and `load_method: Literal["power","pace","hr","source","rpe","none"]`, computed with `activity_load` from the already loaded row and annotation.

### D5. Dashboard screen
`src/routes/+page.svelte` replaces the placeholder:
- Header row: Fitness, Fatigue, Form from the last entry of the daily series (today), rounded to whole numbers.
- Range control: three buttons (6 weeks = 42 days, 3 months = 91 days, 1 year = 365 days), default 3 months. Changing it refetches `/api/load/daily`; the weekly list does not depend on it.
- `src/lib/FitnessChart.svelte`: one uPlot with CTL, ATL and TSB lines on one scale plus daily load as bars on a second scale (uPlot `paths.bars`); the legend shows date, values and load on hover.
- `src/lib/WellnessChart.svelte`: one small uPlot per measure (HRV ms, resting HR bpm, sleep h), `spanGaps: false` so nulls are gaps; the page shows "No data" instead when every value is null.
- Weekly list: `/api/load/weeks?until=<today>&count=8`; each row shows the Monday date, `formatDuration` total, load, and one line per sport (name from `/api/sports`, time, load).
- Empty state: when `/api/sync/status` reports zero stored activities, show the message with a link to Settings and fetch nothing else.
- Dates: local "today" and range start computed in the browser and sent as `YYYY-MM-DD`; a small `isoDate(d)` helper in `locale.ts`.
- Colours: new tokens `--chart-fitness`, `--chart-fatigue`, `--chart-form`, `--chart-load` in `tokens.css`, read with `getComputedStyle` as `StreamCharts.svelte` does, with the contrast check extended in `tokens.test.ts` (3:1 against `--bg` for graphical elements).
- Page tests mock both chart components, as the activity detail tests do; uPlot is imported statically because the Dashboard is the start screen and needs it right away.

### D6. Load on the activity screens
List entries and the detail header show `42 HR` style text from `load` and a label map (`power`->Power, `pace`->Pace, `hr`->HR, `source`->Source, `rpe`->RPE); nothing for `none`. The detail page already replaces its activity with the `saveFeedback` response, so the load updates without extra code.

## Risks / Trade-offs

- [The method is inferred by equality, so equal power and HR loads report `power`] → Order power, pace, HR follows intervals.icu's own preference; the value is right either way, only the label could differ.
- [sRPE loads are on a different scale from TSS-like loads] → One named constant, documented in D2; can be tuned later without a schema change (nothing is stored).
- [Our CTL/ATL differ slightly from intervals.icu (formula, sRPE sessions included)] → Expected and stated in the proposal; the stored wellness `ctl`/`atl` stay untouched for comparison.
- [Compute on read gets slower as history grows] → Measured in task 2; a cache can be added later behind the same functions.
- [Activities whose start time crosses midnight in another timezone during travel] → The activity's own UTC offset decides the day, as the spec states.

## Migration Plan

Migration `0007` runs at startup (add columns, backfill from `raw_json`). Rollback: restore the pre-upgrade backup, as for every upgrade (README). No data outside `activity` changes.
