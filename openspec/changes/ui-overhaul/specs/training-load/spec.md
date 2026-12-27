# Spec Delta

## MODIFIED Requirements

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
