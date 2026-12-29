# Spec Delta

## ADDED Requirements

### Requirement: Read health history
A read tool SHALL return, for a range of at most 366 days, one entry per day that has health data or a check-in, oldest first, with HRV, resting heart rate, sleep time and score, the four check-in answers and the note, each none when missing. Its description SHALL say which end of each check-in scale is good.

#### Scenario: Relate sleep and stress
- **WHEN** a client asks for the last 90 days
- **THEN** each entry holds the sleep and the check-in of the same day

#### Scenario: Only a check-in
- **WHEN** a day has a check-in but no health data
- **THEN** its entry holds the answers, and the health values are none

#### Scenario: Range too long
- **WHEN** a client asks for 400 days
- **THEN** it gets a tool error naming the limit

## MODIFIED Requirements

### Requirement: Read weeks
A read tool SHALL return 1 to 12 weeks from a Monday. Each week SHALL carry its plan, push state and planned and done totals, and each day its fitness, fatigue and form, its check-in when there is one, its workouts (ID, steps, estimated time and load, status, matched activity) and its unplanned activities.

#### Scenario: Today's workout
- **WHEN** today has a run with a warm-up, 5 repeats and a cool-down
- **THEN** its week lists it on today's date with its note, every step and target, and its estimated time and load

#### Scenario: Not a Monday
- **WHEN** a client asks for weeks from a Tuesday
- **THEN** it gets a tool error saying the week must start on a Monday

#### Scenario: Check-in on a day
- **WHEN** Wednesday has a check-in with soreness 4 and the note "Heavy legs"
- **THEN** Wednesday's entry holds both, and a day without a check-in holds none
