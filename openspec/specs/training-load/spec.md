# training-load Specification

## Purpose

Load figures from the training record: per-activity load, the daily fitness/fatigue/form series and weekly totals per sport, served for the Dashboard and Planner.

## Requirements

### Requirement: Activity load from the source
When intervals.icu calculated a load above zero, it SHALL be the activity's load, with method `power`, `pace` or `hr` when it equals the source load from that input (checked in that order), else `source`.

#### Scenario: Load from power
- **WHEN** a virtual ride has training load 22, power load 22 and HR load 23
- **THEN** its load is 22 with method `power`

#### Scenario: Load from heart rate
- **WHEN** a run has training load 42, HR load 42 and no power or pace load
- **THEN** its load is 42 with method `hr`

#### Scenario: Source load wins over RPE
- **WHEN** an activity has training load 42 and RPE 9
- **THEN** its load is 42 and its method is not `rpe`

### Requirement: Session-RPE load
Without a source load above zero, the load SHALL be moving minutes (elapsed if moving is missing) times the effective RPE (user, else source) divided by 6, rounded, with method `rpe`.

#### Scenario: Strength session with RPE
- **WHEN** a 60-minute strength session without source load has user RPE 7
- **THEN** its load is 70 with method `rpe`

#### Scenario: Source RPE used
- **WHEN** a 45-minute padel session without source load has source RPE 6 and no user RPE
- **THEN** its load is 45 with method `rpe`

#### Scenario: Zero source load treated as missing
- **WHEN** an activity has source load 0, 30 moving minutes and RPE 4
- **THEN** its load is 20 with method `rpe`

### Requirement: Activity without load
An activity with neither a source load above zero nor both an effective RPE and a duration SHALL have load 0 with method `none`.

#### Scenario: No load data
- **WHEN** a mobility session has no source load and no RPE
- **THEN** its load is 0 with method `none`

### Requirement: Loads always current
Loads and everything built from them SHALL reflect current activities, feedback and overrides on every read, with no separate recompute step.

#### Scenario: RPE change updates load
- **WHEN** the user changes the RPE of a 60-minute strength session without source load from 7 to 9
- **THEN** the next read reports load 90, and that day's daily load rises by 20

#### Scenario: New activity after a sync
- **WHEN** a sync imports a new activity with a source load
- **THEN** the next read of the daily series includes it on its day

### Requirement: Daily load
A day's load SHALL be the sum of loads of non-hidden activities starting that day in local time, 0 without any.

#### Scenario: Two sessions on one day
- **WHEN** a run with load 42 and a strength session with load 30 start on 2026-12-10 local time
- **THEN** the daily load of 2026-12-10 is 72

#### Scenario: Local day decides
- **WHEN** an activity starts 23:30 local on 2026-12-10 (22:30 UTC at UTC+1)
- **THEN** it counts for 2026-12-10

#### Scenario: Hidden activity not counted
- **WHEN** a run with load 42 and a hidden ride with load 60 start on 2026-12-10
- **THEN** the daily load is 42, and fitness, fatigue and form exclude the ride

### Requirement: Fitness, fatigue and form
For each day the service SHALL compute CTL and ATL as `previous + (daily load - previous) / N` (N = 42 for CTL, 7 for ATL), starting from 0 before the first activity day, and TSB as CTL minus ATL of the same day.

#### Scenario: First training day
- **WHEN** the earliest activity has load 70 on 2026-01-05
- **THEN** that day reports CTL 1.67, ATL 10.0 and TSB -8.33 (two decimals)

#### Scenario: Rest day decays
- **WHEN** the day after CTL 50 and ATL 70 has no activities
- **THEN** it reports CTL 48.81, ATL 60.0 and TSB -11.19

#### Scenario: Range starts after history
- **WHEN** a client requests a range starting years after the first activity
- **THEN** its first day carries CTL and ATL built from the whole prior history, not restarted from 0

### Requirement: Daily series API
The service SHALL return, for an inclusive range of at most 400 days, one entry per day with date, daily load, total moving time, CTL, ATL, TSB and that day's HRV, resting HR and sleep duration (empty without wellness value).

#### Scenario: Series for a range
- **WHEN** a client requests 2026-12-01 to 2026-12-14
- **THEN** the response holds 14 entries in date order with load, CTL, ATL, TSB and wellness values

#### Scenario: Day without wellness
- **WHEN** a day has no wellness record
- **THEN** its HRV, resting HR and sleep are empty and its load values present

#### Scenario: Invalid range
- **WHEN** the start is after the end, or the range exceeds 400 days
- **THEN** the service answers with a validation error

#### Scenario: No activities stored
- **WHEN** no activities are stored
- **THEN** every entry has load, CTL, ATL and TSB 0

#### Scenario: Moving time per day
- **WHEN** a day has a run of 40 min, a ride of 60 min and a hidden walk of 30 min
- **THEN** its moving time is 6000 s

#### Scenario: Day without activities
- **WHEN** a day has no activities
- **THEN** its moving time is 0

### Requirement: Weekly totals API
The service SHALL return, for 1 to 52 weeks ending with the week containing a given date, one Monday-Sunday entry per week, newest first, with total moving time, distance and load and those per effective sport, counting only non-hidden activities. A distance SHALL be null when no counted activity has one.

#### Scenario: Week split by sport
- **WHEN** a week has two runs of 1 h / load 50 and one ride of 2 h / load 100
- **THEN** it reports 4 h and load 200 total, run 2 h / 100, ride 2 h / 100

#### Scenario: Override moves time between sports
- **WHEN** a `Run` activity in that week is overridden to `orienteering`
- **THEN** its time and load count under `orienteering`, not `run`

#### Scenario: Empty week
- **WHEN** a week in the span has no activities
- **THEN** its entry has zero time, zero load and no sports

#### Scenario: Week count out of range
- **WHEN** a client requests 0 or 53 weeks
- **THEN** the service answers with a validation error

#### Scenario: Distance by sport
- **WHEN** a week has runs of 10 000 m and 12 000 m and a ride of 45 000 m
- **THEN** it reports 67 000 m total, run 22 000 m and ride 45 000 m

#### Scenario: Sport without distance
- **WHEN** a week has a gym session without distance and a run of 8 000 m
- **THEN** gym reports a null distance and the total is 8 000 m

#### Scenario: Hidden activity not in totals
- **WHEN** a week has a run of 1 h and a hidden ride of 2 h
- **THEN** it reports 1 h total and no ride
