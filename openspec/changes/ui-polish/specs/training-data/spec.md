## MODIFIED Requirements

### Requirement: Recovery summary API
The service SHALL return, for the client's current date, a recovery summary from wellness: HRV 7-day average and 60-day baseline (mean, standard deviation), resting HR 7-day average and 60-day baseline (mean, standard deviation), and the newest sleep (duration, score) of the current date or the day before. Windows SHALL end on the current date. An average SHALL be null with fewer than 3 values in 7 days, a baseline with fewer than 14 in 60 days.

#### Scenario: Full summary
- **WHEN** every day of the last 60 has HRV, resting HR and sleep
- **THEN** the summary holds both averages, both baselines with their standard deviations and today's sleep duration and score

#### Scenario: Too little data
- **WHEN** only 2 of the last 7 days have HRV
- **THEN** the HRV 7-day average is null

#### Scenario: Sleep from yesterday
- **WHEN** today has no sleep and yesterday has 7 h 10 min with score 81
- **THEN** the sleep is 25800 s with score 81 for yesterday's date

#### Scenario: No recent sleep
- **WHEN** neither today nor yesterday has sleep
- **THEN** the sleep is null
