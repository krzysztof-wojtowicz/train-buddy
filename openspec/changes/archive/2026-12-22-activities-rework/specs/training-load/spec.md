# Spec Delta

## MODIFIED Requirements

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
