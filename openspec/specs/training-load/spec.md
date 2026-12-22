# training-load Specification

## Purpose

Turns the training record into load figures: a training load for every activity, the daily fitness, fatigue and form series built from it, and weekly totals per sport, served through a read API for the Dashboard and later the planner.

## Requirements

### Requirement: Activity load from the source
When intervals.icu calculated a training load above zero for an activity, that value SHALL be the activity's load. Its method SHALL be `power`, `pace` or `hr` when the value equals the source's load from that input (checked in that order), and `source` otherwise.

#### Scenario: Load from power
- **WHEN** a virtual ride is imported with an intervals.icu training load of 22, a power load of 22 and a heart-rate load of 23
- **THEN** the activity's load is 22 with method `power`

#### Scenario: Load from heart rate
- **WHEN** a run is imported with an intervals.icu training load of 42, a heart-rate load of 42 and no power or pace load
- **THEN** the activity's load is 42 with method `hr`

#### Scenario: Source load wins over RPE
- **WHEN** an activity with an intervals.icu training load of 42 also has an RPE of 9
- **THEN** the activity's load is 42 and its method is not `rpe`

### Requirement: Session-RPE load
When an activity has no source load above zero, its load SHALL be the moving time in minutes multiplied by its effective RPE (the user's RPE, else the source RPE) and divided by 6, rounded to a whole number, with method `rpe`. Elapsed time SHALL be used when moving time is missing.

#### Scenario: Strength session with RPE
- **WHEN** a 60-minute strength session without a source load has an RPE of 7 entered by the user
- **THEN** the activity's load is 70 with method `rpe`

#### Scenario: Source RPE used
- **WHEN** a 45-minute padel session without a source load has an intervals.icu RPE of 6 and no user RPE
- **THEN** the activity's load is 45 with method `rpe`

#### Scenario: Zero source load treated as missing
- **WHEN** an activity has an intervals.icu training load of 0, a moving time of 30 minutes and an RPE of 4
- **THEN** the activity's load is 20 with method `rpe`

### Requirement: Activity without load
An activity with neither a source load above zero nor both an effective RPE and a duration SHALL have load 0 with method `none`.

#### Scenario: No load data
- **WHEN** a mobility session has no source load and no RPE
- **THEN** the activity's load is 0 with method `none`

### Requirement: Loads always current
Activity loads and everything built from them SHALL reflect the current activities, feedback and sport overrides on every read, with no separate recompute step.

#### Scenario: RPE change updates load
- **WHEN** the user changes the RPE of a 60-minute strength session without a source load from 7 to 9
- **THEN** the next read reports load 90 for that activity, and that day's daily load rises by 20

#### Scenario: New activity after a sync
- **WHEN** a sync imports a new activity with a source load
- **THEN** the next read of the daily series includes its load on its day

### Requirement: Daily load
The daily load of a calendar day SHALL be the sum of the loads of the activities that are not hidden and start on that day in the activity's local time. Days without such activities SHALL have daily load 0.

#### Scenario: Two sessions on one day
- **WHEN** a run with load 42 and a strength session with load 30 start on 2026-12-10 local time
- **THEN** the daily load of 2026-12-10 is 72

#### Scenario: Local day decides
- **WHEN** an activity starts at 23:30 local time on 2026-12-10, which is 2026-12-10 22:30 UTC at UTC+1
- **THEN** its load counts for 2026-12-10

#### Scenario: Hidden activity not counted
- **WHEN** a run with load 42 and a hidden ride with load 60 start on 2026-12-10 local time
- **THEN** the daily load of 2026-12-10 is 42, and fitness, fatigue and form are computed without the ride

### Requirement: Fitness, fatigue and form
For each day the service SHALL compute fitness (CTL) and fatigue (ATL) as `previous + (daily load - previous) / N`, with N = 42 for CTL and N = 7 for ATL, starting from 0 before the first day with an activity, and form (TSB) as CTL minus ATL of the same day.

#### Scenario: First training day
- **WHEN** the earliest stored activity has load 70 on 2026-01-05
- **THEN** that day reports CTL 1.67, ATL 10.0 and TSB -8.33 (rounded to two decimals)

#### Scenario: Rest day decays
- **WHEN** the day after reaching CTL 50 and ATL 70 has no activities
- **THEN** that day reports CTL 48.81, ATL 60.0 and TSB -11.19

#### Scenario: Range starts after history
- **WHEN** a client requests a range that starts years after the first activity
- **THEN** the first day of the range carries the CTL and ATL built from the whole history before it, not values restarted from 0

### Requirement: Daily series API
The service SHALL return, for an inclusive date range of at most 400 days, one entry per day with the date, daily load, CTL, ATL, TSB, and that day's HRV, resting heart rate and sleep duration from wellness, each empty when wellness has no value.

#### Scenario: Series for a range
- **WHEN** a client requests the series from 2026-12-01 to 2026-12-14
- **THEN** the response holds 14 entries in date order with load, CTL, ATL, TSB and wellness values

#### Scenario: Day without wellness
- **WHEN** a day in the range has no wellness record
- **THEN** its entry has empty HRV, resting heart rate and sleep, and its load values are still present

#### Scenario: Invalid range
- **WHEN** a client requests a range whose start is after its end, or that spans more than 400 days
- **THEN** the service answers with a validation error

#### Scenario: No activities stored
- **WHEN** a client requests a range while no activities are stored
- **THEN** every entry has load, CTL, ATL and TSB 0

### Requirement: Weekly totals API
The service SHALL return, for a given number of weeks (1 to 52) ending with the week that contains a given date, one entry per Monday-to-Sunday week, newest first, with total moving time, distance and load, and the moving time, distance and load of each effective sport trained that week, counting only activities that are not hidden. A distance SHALL be null when none of the counted activities has a distance.

#### Scenario: Week split by sport
- **WHEN** a week holds two runs with 1 h and load 50 each and one ride with 2 h and load 100
- **THEN** that week's entry reports 4 h and load 200 in total, run 2 h and load 100, ride 2 h and load 100

#### Scenario: Override moves time between sports
- **WHEN** a `Run` activity in that week has its sport overridden to `orienteering`
- **THEN** its time and load count under `orienteering` and no longer under `run`

#### Scenario: Empty week
- **WHEN** a week in the requested span has no activities
- **THEN** its entry is present with zero time, zero load and no sports

#### Scenario: Week count out of range
- **WHEN** a client requests 0 or 53 weeks
- **THEN** the service answers with a validation error

#### Scenario: Distance by sport
- **WHEN** a week holds runs of 10 000 m and 12 000 m and a ride of 45 000 m
- **THEN** that week's entry reports 67 000 m in total, run 22 000 m and ride 45 000 m

#### Scenario: Sport without distance
- **WHEN** a week holds one gym session without distance and one run of 8 000 m
- **THEN** the gym entry reports a null distance and the week total 8 000 m

#### Scenario: Hidden activity not in totals
- **WHEN** a week holds a run of 1 h and a hidden ride of 2 h
- **THEN** that week's entry reports 1 h in total and no ride
