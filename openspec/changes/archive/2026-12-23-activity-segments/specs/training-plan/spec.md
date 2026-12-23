# Spec Delta

## MODIFIED Requirements

### Requirement: Workout steps
Steps SHALL be an ordered list of at most 50 entries, each a step or a repeat. A step SHALL have a type (`warmup`, `interval`, `steady`, `rest`, `cooldown`, `other`), a length and an optional target. The length SHALL be whole seconds above zero, whole meters above zero, or lap: the step ends when the lap button is pressed and has a planned time in whole seconds above zero, 600 s when none is stored. A repeat SHALL hold a count of 2-99 and 1-20 steps, and SHALL NOT hold a repeat.

#### Scenario: Repeat of steps
- **WHEN** a client saves a warm-up until lap, a repeat 10x of a 1000 m interval and a 120 s rest, and a cool-down
- **THEN** the workout returns those steps in that order

#### Scenario: Other step saved
- **WHEN** a client saves a 5 min step of type `other`
- **THEN** the workout returns it with that type

#### Scenario: Steady step saved
- **WHEN** a client saves a 2 h step of type `steady` at power zone 2
- **THEN** the workout returns it with that type and its estimate holds one steady segment

#### Scenario: Nested repeat rejected
- **WHEN** a client saves a repeat that holds a repeat
- **THEN** the service answers with a validation error and nothing changes

#### Scenario: Invalid step rejected
- **WHEN** a client saves a step with length 0, an unknown type or a repeat count of 1
- **THEN** the service answers with a validation error and nothing changes

### Requirement: Activity references in the week view
Each activity in the week view, fulfilling or unplanned, SHALL carry its ID, name, effective sport, start time, moving time, distance (or none), load, load method, effective RPE and feel (user value, else source value, else none) as in activity-feedback, and its profile (activity-segments / Activity profile). A fulfilling activity SHALL also carry its plan match score and whether it is approximate, or none.

#### Scenario: Activity with feedback
- **WHEN** a run of 12100 m has user RPE 7 and source feel 4 converted
- **THEN** its week view entry holds distance 12100, RPE 7 and feel 4

#### Scenario: Activity without feedback
- **WHEN** an indoor ride has no distance and no RPE or feel at any source
- **THEN** its week view entry holds no distance, RPE or feel

#### Scenario: Profile and match in the week view
- **WHEN** a ride with 10 device segments fulfils a workout with a paired score of 92
- **THEN** its week view entry holds a profile of 10 segments and score 92, not approximate

#### Scenario: Unplanned activity has no match
- **WHEN** an activity fulfils no workout
- **THEN** its week view entry holds its profile and no score
