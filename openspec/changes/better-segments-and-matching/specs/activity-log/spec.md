# Spec Delta

## ADDED Requirements

### Requirement: Planned workout picker
In edit mode the detail screen SHALL offer, when the activity's local day has planned workouts, a "Planned workout" picker with "Automatic", each workout of the day, and "None". Saving SHALL store the choice. Without planned workouts that day it SHALL NOT be shown.

#### Scenario: Pick a workout
- **WHEN** the user picks the second of two planned workouts and saves
- **THEN** the detail shows the plan match of that workout without a reload

#### Scenario: Current choice shown
- **WHEN** edit mode is opened for an activity set to fulfil none
- **THEN** the picker shows "None"

#### Scenario: Day without a plan
- **WHEN** the activity's day has no planned workout
- **THEN** edit mode has no planned workout picker
