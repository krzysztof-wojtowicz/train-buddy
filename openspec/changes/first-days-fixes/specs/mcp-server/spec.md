# Spec Delta

## MODIFIED Requirements

### Requirement: Read health history
A read tool SHALL return, for a range of at most 366 days, one entry per day that has health data or a check-in, oldest first, with HRV, resting heart rate, sleep time and score, the four check-in answers, the alcohol of the day before and the note, each none when missing. Its description SHALL say which end of each check-in scale is good and what the alcohol values mean.

#### Scenario: Relate sleep and stress
- **WHEN** a client asks for the last 90 days
- **THEN** each entry holds the sleep and the check-in of the same day

#### Scenario: Only a check-in
- **WHEN** a day has a check-in but no health data
- **THEN** its entry holds the answers, and the health values are none

#### Scenario: Range too long
- **WHEN** a client asks for 400 days
- **THEN** it gets a tool error naming the limit
