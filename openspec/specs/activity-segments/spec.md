# activity-segments Specification

## Purpose
Typed segments of every activity, from its device laps and detected from its streams, so done activities can be drawn as a workout profile, corrected by the user and compared with the planned workout they fulfil.

## Requirements

### Requirement: Segment sources
Each activity SHALL have detected segments, and device segments when its original file holds laps. Device segments SHALL be its laps one to one, in order. Each segment SHALL carry index, type, whether the type is corrected, start offset, duration, distance, average speed, average heart rate, average power, intensity and zone, each value only when known.

#### Scenario: Activity with laps
- **WHEN** a run's FIT file holds five laps and its streams are stored
- **THEN** it has five device segments matching the laps and its own detected segments

#### Scenario: Activity without laps
- **WHEN** an activity's original file is GPX
- **THEN** it has detected segments and no device segments

#### Scenario: Nothing to detect from
- **WHEN** an activity has neither laps nor streams
- **THEN** it has one detected segment covering its moving time, without intensity

### Requirement: Segment intensity
A segment's intensity SHALL come from average power / FTP for the ride family with power and an FTP, otherwise from average heart rate (Heart rate on the zone scale). A run without heart rate SHALL use grade-adjusted speed / threshold speed. Without any usable signal and threshold the intensity SHALL be none. The zone SHALL be the zone 1-7 whose intensity is nearest.

#### Scenario: Ride with power
- **WHEN** a ride lap averages 250 W and the ride FTP is 250 W
- **THEN** its intensity is 1.0 and its zone 4

#### Scenario: Ride without power meter
- **WHEN** a ride has no power, its heart-rate zone 1 ends at 150 bpm and zone 2 at 167, and a lap averages 153 bpm
- **THEN** the lap is in zone 2

#### Scenario: Run without heart rate
- **WHEN** a run has no heart rate and a lap's grade-adjusted speed equals the threshold speed
- **THEN** its intensity is 1.0

#### Scenario: No thresholds
- **WHEN** an activity's family has no FTP, threshold pace, LTHR or heart-rate zones
- **THEN** its segments have no intensity and no zone

### Requirement: Detected segments
Detection SHALL use the activity's intensity signal per second, smoothed over 30 s, with pauses over 10 s left out. It SHALL start a new segment where the smoothed signal changes zone and stays there, then merge every segment shorter than 60 s into the neighbour of nearest intensity, and merge neighbours whose intensities differ by less than 0.05. Each detected segment SHALL carry the averages of its samples.

#### Scenario: Easy run is one segment
- **WHEN** a 50 min run stays in zone 2 apart from short drifts under 60 s
- **THEN** it has one detected segment of 50 min

#### Scenario: Interval ride
- **WHEN** a ride with power holds 10 min in zone 1, five times 3 min in zone 5 with 3 min in zone 1, and 10 min in zone 1
- **THEN** it has 11 detected segments within 30 s each of those durations, the last 3 min in zone 1 joined with the final 10 min

#### Scenario: Steady zones of a ride
- **WHEN** a ride with power holds 10 min in zone 1 and 40 min in zone 2
- **THEN** it has two detected segments

#### Scenario: Short spike merged
- **WHEN** a steady zone 2 ride has a 20 s sprint
- **THEN** the sprint is no segment of its own

#### Scenario: Pause left out
- **WHEN** a run stops for 2 min at a crossing
- **THEN** the pause adds no segment and no duration

### Requirement: Segment classification
Both sources SHALL be typed by one rule. Low means zone 1-2, work means zone 3 or higher. Work segments are `interval`. With no work segment every segment is `warmup`. Otherwise leading low segments are `warmup`, trailing low ones `cooldown` and low ones between work `rest`. A segment without intensity is `other`.

#### Scenario: Steady run
- **WHEN** a run's segments are all zone 2
- **THEN** every segment is warmup

#### Scenario: Intervals
- **WHEN** segments are zone 1 for 10 min, five times zone 5 with zone 1 between them, then zone 1 for 13 min
- **THEN** the types are warmup, five intervals with four rests between them, then cooldown

#### Scenario: Single tempo block
- **WHEN** segments are zone 1 for 10 min, zone 3 for 20 min and zone 1 for 10 min
- **THEN** the types are warmup, interval and cooldown

#### Scenario: Long easy start
- **WHEN** segments are zone 2 for 45 min, then zone 5 for 5 min, then zone 2 for 10 min
- **THEN** the types are warmup, interval and cooldown

#### Scenario: Unknown intensity
- **WHEN** a strength session has one segment without intensity
- **THEN** it is other

### Requirement: Device laps typed from the plan
When an activity fulfils a planned workout and its device segment count equals the workout's expanded step count, each device segment SHALL take the type of the step at its position instead of the classified type.

#### Scenario: Structured workout recorded
- **WHEN** a Zwift ride fulfils a workout of warm-up, 4x interval and rest, and cool-down and has 10 laps
- **THEN** its device segments are typed warmup, four times interval and rest, and cooldown

#### Scenario: Lap count differs
- **WHEN** the same workout is fulfilled by a ride with 3 laps
- **THEN** its device segments are typed by the classification rule

### Requirement: Segment type correction
The service SHALL let a client set or clear the type of one segment of one source. A corrected type SHALL replace the computed type everywhere the segment is used, and clearing SHALL restore the computed type. An unknown activity, source or index SHALL be answered with not found; an unknown type with a validation error.

#### Scenario: Correct a lap
- **WHEN** the client sets device segment 3 of a run to interval
- **THEN** the detail reports segment 3 as interval, marked corrected

#### Scenario: Clear a correction
- **WHEN** the client clears that correction
- **THEN** segment 3 shows its computed type and is not marked corrected

#### Scenario: Unknown segment
- **WHEN** the client corrects device segment 9 of an activity with 5 laps
- **THEN** the service answers not found and nothing changes

### Requirement: Corrections are user data
Type corrections SHALL survive re-import, rebuild and recomputation. A device correction SHALL be kept while the lap exists. Detected corrections SHALL be dropped when recomputation changes the detected segment boundaries.

#### Scenario: Rebuild keeps corrections
- **WHEN** an activity with a corrected device segment is rebuilt from raw
- **THEN** the correction still applies

#### Scenario: New detection drops detected corrections
- **WHEN** a recomputation moves the boundaries of an activity's detected segments
- **THEN** its detected corrections are removed and its device corrections stay

### Requirement: Segments kept as derived data
Segments SHALL be derived data, deletable and recomputable from stored laps, streams and thresholds without contacting the source. They SHALL be computed when laps or streams are stored or rebuilt, for earlier activities, and again when the athlete's thresholds or the detection version change.

#### Scenario: Earlier activities filled
- **WHEN** the service is upgraded on a database with stored activities
- **THEN** each activity gets its segments without contacting the source

#### Scenario: New FTP
- **WHEN** a sync brings a new ride FTP
- **THEN** ride segment intensities, zones and types are recomputed with it

#### Scenario: Recomputed equals computed
- **WHEN** all segments are deleted and recomputed
- **THEN** each equals the one computed before

### Requirement: Activity profile
Each activity SHALL have a profile: its segments as type, duration and intensity, taken from device segments when present, else detected segments, with corrections applied.

#### Scenario: Profile from laps
- **WHEN** an activity has 6 device segments and 4 detected ones
- **THEN** its profile has 6 entries

#### Scenario: Profile from detection
- **WHEN** an activity has no laps and 3 detected segments
- **THEN** its profile has 3 entries

### Requirement: Plan match score
An activity fulfilling a planned workout whose estimate has segments with a duration or distance SHALL have a plan match score 0-100. Planned and done segments SHALL be paired when every planned segment has its laps (Extra laps of a plan), else one to one with the detected segments when the counts are equal, else approximately (Approximate plan match).

#### Scenario: Paired match
- **WHEN** a workout of 5 segments is fulfilled by a ride with 5 device segments
- **THEN** the score pairs them one to one and is not approximate

#### Scenario: Approximate match
- **WHEN** a workout of 8 segments is fulfilled by a run with 3 laps and 5 detected segments
- **THEN** the score compares 100 parts and is approximate

#### Scenario: No score without plan
- **WHEN** an activity fulfils no workout, or one without steps
- **THEN** it has no plan match score

#### Scenario: Distance steps without a target
- **WHEN** a paired planned segment has no known length to compare with
- **THEN** it has no score of its own and is shown next to its lap

### Requirement: Plan match formula
For each pair, time SHALL be 1 - min(1, |done - planned| / planned) of durations (for parts: of the total durations; for a distance step: of distances, Distance steps of a plan) and intensity 1 - min(1, max(0, |done - planned| - 0.05) / planned) of intensity factors. A pair's score SHALL be time x intensity, or time alone when either intensity is none. The score SHALL be the planned-duration-weighted mean x 100, rounded.

#### Scenario: Perfect execution
- **WHEN** every done segment has the planned duration and an intensity within 0.05 of the plan
- **THEN** the score is 100

#### Scenario: Short interval
- **WHEN** a workout has one 600 s segment at intensity 1.0 done as 480 s at intensity 1.0
- **THEN** the score is 80

#### Scenario: Too easy
- **WHEN** a workout has one 600 s segment at intensity 1.0 done as 600 s at intensity 0.85
- **THEN** the score is 90

#### Scenario: Planned step without target
- **WHEN** a planned segment has no intensity
- **THEN** its pair scores on time alone

### Requirement: Per-step plan scores
A paired plan match SHALL also give each pair its own score: the pair score of the plan match formula x 100, rounded, in planned order. An approximate match SHALL have no per-step scores.

#### Scenario: Scores per pair
- **WHEN** a workout of two 600 s steps at intensity 1.0 is paired with segments of 480 s at 1.0 and 600 s at 0.85
- **THEN** the step scores are 80 and 90 and the overall score is 85

#### Scenario: No step scores when approximate
- **WHEN** a match is approximate
- **THEN** it has no per-step scores

### Requirement: Stored steady segments are converted
When the service is upgraded, no stored segment and no correction SHALL keep the type `steady`: segments SHALL take the type the current classification gives them, and a correction to `steady` SHALL be removed, so its segment shows the computed type. Other corrections SHALL stay.

#### Scenario: Old activity
- **WHEN** an activity stored before the upgrade had only steady segments in zone 2
- **THEN** its detail shows them as warm-ups right after the upgrade, without a new download

#### Scenario: Corrected to steady
- **WHEN** a lap in zone 4 had been corrected to steady and another one to rest
- **THEN** the first shows a computed interval, not marked corrected, and the second is still a corrected rest

### Requirement: Approximate plan match
Planned and done segments that cannot be paired SHALL both be split into 100 equal parts of their own duration and compared part by part, the match then approximate. It SHALL need a duration for every planned segment; without it there SHALL be no score.

#### Scenario: Planned total unknown
- **WHEN** a planned segment has no duration and the laps do not pair
- **THEN** there is no plan match score

### Requirement: Heart rate on the zone scale
An intensity from heart rate SHALL be placed on the scale of zone intensities (training-plan / Step intensity) by the athlete's heart-rate zones, so that its zone is the heart-rate zone the value falls in. Without heart-rate zones it SHALL be heart rate / LTHR.

#### Scenario: Run in heart-rate zones
- **WHEN** a run lap averages 146 bpm at a fast pace and heart-rate zone 1 ends at 157 bpm
- **THEN** the lap is in zone 1

#### Scenario: No heart-rate zones
- **WHEN** only the LTHR of 170 is known and a lap averages 153 bpm
- **THEN** its intensity is 0.9

### Requirement: Detection from heart rate
When the signal is heart rate, detected segments SHALL last at least 120 s instead of 60 s, and neighbours that are both in zone 1-2 SHALL be merged.

#### Scenario: Easy run in heart-rate zones
- **WHEN** a 50 min run stays in heart-rate zones 1 and 2 apart from drifts to zone 3 under 2 min
- **THEN** it has one detected segment of 50 min

#### Scenario: Tempo block in heart-rate zones
- **WHEN** a run holds 15 min in zone 1, 30 min in zone 3 and 15 min in zone 1
- **THEN** it has three detected segments

### Requirement: Run laps typed by contrast
Laps of a run SHALL be typed by their pace intensity over the whole lap, standing included. A lap SHALL be work when that is at least 0.85, 5% above both neighbours and 25% above one, and SHALL NOT be work when it is 15% below both. Otherwise, or without pace, its zone decides. A lap shorter than 8 s SHALL never be work and SHALL be skipped as a neighbour.

#### Scenario: Short intervals of a run
- **WHEN** a run has laps of 15 min easy, 10 times 1 min fast and 1 min jogging, and 10 min easy, where the heart rate is still in zone 1 in the first fast lap and in zone 4 in the later jogging laps
- **THEN** the fast laps are intervals, the jogging laps between them rests, the first lap warmup and the last cooldown

#### Scenario: Kilometre laps
- **WHEN** an easy run in zone 1 has laps of 1 km whose paces differ by less than 15%
- **THEN** every lap is warmup

#### Scenario: Walking and standing in the rests
- **WHEN** a runner covers 30 m in a rest of 60 s, a few seconds of it jogging
- **THEN** the rest's pace counts the standing time and the lap is a rest

#### Scenario: Button slips
- **WHEN** the last interval is followed by a lap of 3 s and one of 48 s standing
- **THEN** the interval stays an interval and both laps after it are cooldown

### Requirement: Repeats and ends of a run
Before the contrast, in a row of at least 6 laps of at most 60 s every other lap SHALL be work: the faster half, or the half with the first lap when they differ by less than 10%. The first and the last lap of a run SHALL NOT be work when their pace is more than 7% below the median of the other work laps.

#### Scenario: Hill repeats
- **WHEN** a run has 8 laps of 20 s uphill, each followed by 28 s back down at the same grade-adjusted pace
- **THEN** the uphill laps are intervals and the downhill laps between them rests

#### Scenario: Cool-down after a rest
- **WHEN** the last lap follows a standing rest and is 16% slower than the intervals
- **THEN** it is cooldown

### Requirement: Measure of the plan match
The done intensity of a pair SHALL be taken in the measure of the planned step's target (heart rate, pace or power), and be the segment's own intensity when that measure is unknown or the step has no target.

#### Scenario: Pace target of a run
- **WHEN** a 60 s step at threshold pace is done in 60 s at threshold pace while the heart rate is still in zone 1
- **THEN** the pair scores 100

#### Scenario: Heart-rate zone target of a run
- **WHEN** a 45 min step in heart-rate zone 2 is done in 45 min with an average in the middle of zone 2 at a fast pace
- **THEN** the pair scores 100

### Requirement: Distance steps of a plan
In a paired match a planned distance step SHALL be compared by distance, not by its estimated duration, when the recorded part has a distance. Unless the step has a pace target, its planned duration in the match and the comparison SHALL be its distance at the speed that was run.

#### Scenario: Short fast repetitions
- **WHEN** a 300 m interval without a target, estimated at 168 s, is run as a 300 m lap in 57 s
- **THEN** it scores 100 and counts as 57 s planned

#### Scenario: Pace target
- **WHEN** a 1000 m interval in 200 s at intensity 1.0 by pace is run as 1000 m in 250 s at 0.8
- **THEN** it scores 85 and counts as 200 s planned

### Requirement: Extra laps of a plan
When a recording has more laps than the plan has steps, consecutive laps SHALL be joined into the step whose length they fit best. Each planned interval SHALL take exactly one work lap and a planned warm-up, rest or cool-down none. Laps before a plan without a warm-up, after a plan without a cool-down, and between two planned intervals without a rest SHALL be left out. When no such assignment exists the laps do not pair.

#### Scenario: Short laps after the last interval
- **WHEN** the plan ends with 400 m, 90 s rest and 10 min cool-down, and the last 400 m is followed by laps of 3, 10, 2, 75 and 600 s
- **THEN** the first four are the rest, the last the cool-down, and the match is not approximate

#### Scenario: Warm-up that is not planned
- **WHEN** a plan of 2 times 3 min and 2 min rest is done between a warm-up and a cool-down lap
- **THEN** these two laps are left out and the score is 100

#### Scenario: Rests that are not planned
- **WHEN** a plan of 3 intervals of 1 km is run with a lap of rest after each
- **THEN** each interval is paired with its 1 km lap

#### Scenario: Another number of intervals
- **WHEN** a plan of 2 intervals is done with 4
- **THEN** the laps do not pair and the match is approximate
