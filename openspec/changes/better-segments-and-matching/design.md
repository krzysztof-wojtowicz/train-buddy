# Design

## Context

- Intensity is one number per segment on the scale of `ZONE_IF` (zone 1 = 0.50 ... zone 7 = 1.50); `zone_of` picks the nearest. Profiles, chips, the match score and Claude's tools read it.
- Heart rate / LTHR is not on that scale: with LTHR 187 zone 1 ends at 157 bpm = 0.84, which `zone_of` calls zone 3.
- A heart-rate zone target is planned as `ZONE_IF[zone]`, a bpm target as bpm / LTHR, and a run is measured by pace, so the three never agree.
- Laps come from the watch. For years the user has recorded workouts with laps, so laps matter more than detection.

## Goals / Non-Goals

**Goals:** heart rate decides effort; laps of short intervals still come out as intervals; planned and done are compared in one measure; one rule for matching in all views.

**Non-Goals:** better load numbers, interval detection without laps from pace, historical thresholds.

## Decisions

**D1. Heart rate is mapped onto the zone scale.** A piecewise linear function sends the upper bound of each heart-rate zone to the middle between two neighbouring `ZONE_IF` values, so `zone_of` returns exactly the athlete's zone and values inside a zone still differ. Without heart-rate zones it stays bpm / LTHR. Alternative: store the zone beside the intensity; that leaves the match and the profile height on the wrong scale.

**D2. Signal: power for the ride family, else heart rate.** A run without heart rate falls back to grade-adjusted pace, so old recordings without a strap keep segments.

**D3. Each segment also keeps its heart-rate and pace intensity** (`hr_intensity`, `pace_intensity`, migration `0028`), averaged over the same samples. The pace one types run laps (D4) and both serve the match (D6).

**D4. Run laps: repeats, then contrast of pace with the neighbours, then the zone.** Heart rate lags: the first repetition of 18x1'/40" averages 152 bpm, zone 1. Pace decides first, measured over the whole lap with standing as zero; the mean of the moving samples alone made a walked rest look fast. Uphill repeats are not faster than the way down, so a row of short laps alternates by position. The rules and limits were set with the planned workouts of the user's training diary (results below). Without pace values the zones decide.

**D5. Detection from heart rate: shortest segment 120 s, and neighbouring zone 1-2 segments are joined.** Power keeps 60 s and its separate easy zones, which Zwift workouts need.

**D6. The match uses the measure of the step's target.** A planned segment carries the kind of its target; the done value is the segment's heart-rate, pace or main intensity, and the main one when that measure is missing. A bpm target is mapped by D1 in the segments of an estimate. The load of a planned workout is still computed from bpm / LTHR, so no planned load changes.

**D7. Matching order.** Links of the user first. Then pairs of the same family ordered by: recording of at least 5 minutes, same sport, closest duration or, without a planned duration, the longest activity.

**D8. The link is a column of `activity_annotation`** (`workout_link`): empty = automatic, 0 = none, else the workout's ID. One activity has at most one workout, annotations are user data that survive sync, and a matched workout is shown as its activity, so the choice belongs on the activity screen. A link to a workout that is deleted or on another day counts as automatic; deleting a workout clears links to it, because SQLite may reuse the ID. Linking a second activity to the same workout clears the first link. A link may cross sport families.

**D9. Recomputation** follows from a new detection version in `segments_key`, which now also holds the heart-rate zones.

**D10. A distance step is judged by its distance.** Its duration is only an estimate; in a match the time at the speed that was run replaces it, so the profile and weights are real. A step with a pace target keeps its time, as pace is what it asks for.

**D11. Extra laps are assigned to steps by a small dynamic program** over consecutive laps, minimizing the relative length error, with one work lap per interval. The API returns the joined part of each step, so the frontend does not repeat the pairing.

## Results on the imported history (2027-01-01)

- 113 runs of 2024: detected segments 1749 -> 418. Easy runs are one segment.
- The laps were compared with the planned workouts of the training diary, on 113 structured runs with laps and 122 easy runs. Where a run has as many laps as the plan has steps (57 runs), 94% of the laps have the right type, 67% before. The number of intervals is right in 66 runs, 1 before; most others were run differently from the plan (8 repetitions instead of 7, a shorter session). In 107 easy runs no lap is an interval, 22 before; most others hold real strides.
- The rules were set on the runs of 2022-2024. Those of 2021, downloaded later, were not used for it: 89% of the laps are right, 71% before.
- Without laps the intervals are found poorly: the number is right in 2 of 16 runs with long hard intervals. Heart rate alone does not separate them, so laps recorded on the watch stay the source to rely on.
- Plan match: distance steps were compared by a guessed time (300 m at the average speed of 8 weeks), so a well-run 10x300 m scored 64. They are compared by distance now (D10), and extra laps are joined to their step (D11).
- Detection takes about 14 ms per activity on a Mac, so about 25 s for 1817. The first start on the Raspberry Pi can take a few minutes; the page is not reachable until then.

## Risks / Trade-offs

- [Past years are judged by today's zones] → as today; noted as out of scope.
- [Short intervals in a run without laps are not found] → preferred to invented ones; the user records laps.
- [Auto laps on hilly trails can differ by 15%] → grade-adjusted pace and the 0.85 floor; checked on the history.
- [Recomputing about 1800 activities delays the first start] → measured before release; one transaction as before.

## Migration Plan

Migration `0028` adds three columns. The start recomputes segments. Rollback: previous commit and the backup, as for every schema change.
