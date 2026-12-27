# Spec Delta

## ADDED Requirements

### Requirement: Newest and average recovery values
The recovery summary SHALL also hold the newest HRV and resting HR of the current date or the day before, and the 7-day average sleep duration, null with fewer than 3 nights.

#### Scenario: Last night
- **WHEN** today has HRV 55 and resting HR 50
- **THEN** the summary holds both next to the 7-day averages

#### Scenario: Few nights
- **WHEN** only 2 of the last 7 days have sleep
- **THEN** the average sleep duration is null

### Requirement: HRV range
The recovery summary SHALL hold the normal HRV range with its source: the newest balanced range Garmin reported within the last 7 days, else the 60-day mean ± one standard deviation, else none.

#### Scenario: Garmin range preferred
- **WHEN** Garmin reports a balanced range of 48 to 62 ms and there are only 9 days with HRV
- **THEN** the range is 48 to 62 with source Garmin and the 60-day baseline is null

#### Scenario: Range from the baseline
- **WHEN** there is no Garmin range and the 60-day mean is 52 with SD 6
- **THEN** the range is 46 to 58

#### Scenario: No range
- **WHEN** there is neither a Garmin range nor a baseline
- **THEN** the range is null
