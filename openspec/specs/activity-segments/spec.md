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
A segment's intensity SHALL be its intensity factor from the activity family's signal and the athlete's current thresholds: ride family average power / FTP; run family grade-adjusted speed / threshold speed; otherwise, or when that signal or threshold is missing, average heart rate / LTHR. Without any usable signal and threshold the intensity SHALL be none. The zone SHALL be the zone 1-7 whose intensity factor (training-plan / Step intensity) is nearest.

#### Scenario: Ride with power
- **WHEN** a ride lap averages 250 W and the ride FTP is 250 W
- **THEN** its intensity is 1.0 and its zone 4

#### Scenario: Ride without power meter
- **WHEN** a ride has no power and a lap averages 153 bpm with ride LTHR 170
- **THEN** its intensity is 0.9 from heart rate

#### Scenario: No thresholds
- **WHEN** an activity's family has no FTP, threshold pace or LTHR
- **THEN** its segments have no intensity and no zone

### Requirement: Detected segments
Detection SHALL use the activity's intensity signal per second, smoothed over 30 s, with pauses over 10 s left out. It SHALL start a new segment where the smoothed signal changes zone and stays there, then merge every segment shorter than 60 s into the neighbour of nearest intensity, and merge neighbours whose intensities differ by less than 0.05. Each detected segment SHALL carry the averages of its samples.

#### Scenario: Easy run is one segment
- **WHEN** a 50 min run stays in zone 2 apart from short drifts under 60 s
- **THEN** it has one detected segment of 50 min

#### Scenario: Interval ride
- **WHEN** a ride holds 10 min in zone 1, five times 3 min in zone 5 with 3 min in zone 1, and 10 min in zone 1
- **THEN** it has 11 detected segments within 30 s each of those durations, the last 3 min in zone 1 joined with the final 10 min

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
An activity fulfilling a planned workout whose estimate has segments with duration SHALL have a plan match score 0-100. Planned and done segments SHALL be paired one to one when the counts are equal (device first, then detected), else both split into 100 equal parts of their own duration, the match then approximate. Planned segments without duration SHALL be left out.

#### Scenario: Paired match
- **WHEN** a workout of 5 segments is fulfilled by a ride with 5 device segments
- **THEN** the score pairs them one to one and is not approximate

#### Scenario: Approximate match
- **WHEN** a workout of 8 segments is fulfilled by a run with 3 laps and 5 detected segments
- **THEN** the score compares 100 parts and is approximate

#### Scenario: No score without plan
- **WHEN** an activity fulfils no workout, or one without steps
- **THEN** it has no plan match score

### Requirement: Plan match formula
For each pair, time SHALL be 1 - min(1, |done - planned| / planned) of durations (for parts: of the total durations) and intensity 1 - min(1, max(0, |done - planned| - 0.05) / planned) of intensity factors. A pair's score SHALL be time x intensity, or time alone when either intensity is none. The score SHALL be the planned-duration-weighted mean x 100, rounded.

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
