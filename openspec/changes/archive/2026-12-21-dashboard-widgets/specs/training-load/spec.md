## MODIFIED Requirements

### Requirement: Weekly totals API
The service SHALL return, for a given number of weeks (1 to 52) ending with the week that contains a given date, one entry per Monday-to-Sunday week, newest first, with total moving time, distance and load, and the moving time, distance and load of each effective sport trained that week. A distance SHALL be null when none of the counted activities has a distance.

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
