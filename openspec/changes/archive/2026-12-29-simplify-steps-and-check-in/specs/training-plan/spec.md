# Spec Delta

## ADDED Requirements

### Requirement: Stored steady steps are converted
When the service is upgraded, every stored `steady` step of planned workouts and templates SHALL become `warmup` with a target in zone 1 or 2, `interval` with any other target, and `other` without a target. Nothing else of the workout SHALL change, its push state included.

#### Scenario: Easy run
- **WHEN** a stored workout has one steady step of 45 min at heart-rate zone 2
- **THEN** after the upgrade it has one warm-up of 45 min at heart-rate zone 2 with the same duration and load

#### Scenario: Tempo inside a repeat
- **WHEN** a template has a repeat holding a steady step at power zone 3
- **THEN** that step is an interval

#### Scenario: Step without a target
- **WHEN** a stored steady step has no target
- **THEN** it is of type other

#### Scenario: Pushed week
- **WHEN** a pushed week holds a workout with a steady step
- **THEN** the week is still shown as pushed after the upgrade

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

#### Scenario: Steady step saved
- **WHEN** a client saves one 6 km step of type `interval` at heart-rate zone 2
- **THEN** the workout returns it with that type and its estimate holds one interval segment

#### Scenario: Steady is unknown
- **WHEN** a client saves a step of type `steady`
- **THEN** the service answers with a validation error and nothing changes
