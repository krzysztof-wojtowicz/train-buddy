## ADDED Requirements

### Requirement: Recovery summary API
The service SHALL return, for the client's current date, a recovery summary from the stored wellness: the HRV 7-day average and its 60-day baseline (mean and standard deviation), the resting heart rate 7-day average and its 60-day mean, and the newest sleep of the current date or the day before (duration and score). The windows SHALL end on the current date. An average SHALL be null with fewer than 3 values in 7 days, and a baseline with fewer than 14 values in 60 days.

#### Scenario: Full summary
- **WHEN** every day of the last 60 days has HRV, resting heart rate and sleep values
- **THEN** the summary holds both 7-day averages, both baselines and today's sleep duration and score

#### Scenario: Too little data
- **WHEN** only 2 of the last 7 days have an HRV value
- **THEN** the HRV 7-day average is null

#### Scenario: Sleep from yesterday
- **WHEN** today has no sleep value and yesterday has 7 h 10 min with score 81
- **THEN** the summary's sleep is 25800 s with score 81 for yesterday's date

#### Scenario: No recent sleep
- **WHEN** neither today nor yesterday has a sleep value
- **THEN** the summary's sleep is null
