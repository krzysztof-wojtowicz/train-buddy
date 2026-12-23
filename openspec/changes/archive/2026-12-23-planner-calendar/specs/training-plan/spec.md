# Spec Delta

## MODIFIED Requirements

### Requirement: Workout steps
Steps SHALL be an ordered list of at most 50 entries, each a step or a repeat. A step SHALL have a type (`warmup`, `interval`, `rest`, `cooldown`, `other`), a length and an optional target. The length SHALL be whole seconds above zero, whole meters above zero, or lap: the step ends when the lap button is pressed and has a planned time in whole seconds above zero, 600 s when none is stored. A repeat SHALL hold a count of 2-99 and 1-20 steps, and SHALL NOT hold a repeat.

#### Scenario: Repeat of steps
- **WHEN** a client saves a warm-up until lap, a repeat 10x of a 1000 m interval and a 120 s rest, and a cool-down
- **THEN** the workout returns those steps in that order

#### Scenario: Other step saved
- **WHEN** a client saves a 5 min step of type `other`
- **THEN** the workout returns it with that type

#### Scenario: Nested repeat rejected
- **WHEN** a client saves a repeat that holds a repeat
- **THEN** the service answers with a validation error and nothing changes

#### Scenario: Invalid step rejected
- **WHEN** a client saves a step with length 0, an unknown type or a repeat count of 1
- **THEN** the service answers with a validation error and nothing changes

## ADDED Requirements

### Requirement: Week range API
For a Monday, a count of 1 to 12 and the client's current date, the service SHALL return that many consecutive weeks, starting with that Monday, in order. Each week SHALL equal the week view of its Monday for the same current date. A non-Monday date or a count outside 1 to 12 SHALL be rejected.

#### Scenario: Four weeks
- **WHEN** a client requests 4 weeks from 2026-12-14 with current date 2026-12-23
- **THEN** the response holds the weeks of 2026-12-14, 2026-12-21, 2026-12-28 and 2027-01-04, in that order

#### Scenario: Same as single weeks
- **WHEN** a client requests 3 weeks from 2026-12-21 with current date 2026-12-23, and the rest of this week and next week have planned workouts
- **THEN** each week, its projected form included, equals the week view of its Monday

#### Scenario: Invalid range
- **WHEN** a client requests weeks from 2026-12-22, or 13 weeks, or 0 weeks
- **THEN** the service answers with a validation error

### Requirement: Week header data
Each week in the week view and the week range SHALL also carry its ISO week number, its week plan (focus and target time, or none), its done distance and, per sport family with any done or planned time, its done time, done distance, done load and planned time. Done values SHALL count all activities of the week, as the done totals do.

#### Scenario: Week number at the year boundary
- **WHEN** a client requests the week of 2026-12-28
- **THEN** its number is 53, and the week of 2027-01-04 has number 1

#### Scenario: Sport split
- **WHEN** a week has a ride of 4860 s / 21 km / load 32, a run of 1860 s / 3.6 km / load 31 and a planned strength workout of 2700 s
- **THEN** ride has 4860 s, 21 km, 32 and no planned time; run has 1860 s, 3.6 km, 31; gym has no done time and 2700 s planned; and the week's done distance is 24.6 km

#### Scenario: Week plan included
- **WHEN** the week of 2027-06-21 has the focus "taper and race"
- **THEN** that week carries the focus, and a week without a plan carries none
