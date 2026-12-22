# Spec Delta

## MODIFIED Requirements

### Requirement: Edit and delete planned workouts
A client SHALL be able to replace every field of a workout, date included, within the forward-only rule, and delete any workout whatever its date; unknown IDs SHALL get 404.

#### Scenario: Move to another day
- **WHEN** a client changes a workout's date from 2026-12-22 to 2026-12-24 with current date 2026-12-22
- **THEN** the week view lists it on 2026-12-24 only

#### Scenario: Delete a workout
- **WHEN** a client deletes a workout
- **THEN** it is no longer listed in the week view

#### Scenario: Delete a past workout
- **WHEN** a client deletes a workout dated 2026-12-21 with current date 2026-12-23
- **THEN** it is deleted and no longer listed in the week view

#### Scenario: Unknown workout
- **WHEN** a client updates or deletes an unknown workout ID
- **THEN** the service answers 404 with a JSON error

## ADDED Requirements

### Requirement: Planning only forward
Creating and updating a workout SHALL take the client's current date. The service SHALL reject with a validation error, changing nothing, a create dated before it, an update setting a date before it, and any update of a workout whose stored date is before it.

#### Scenario: Create today
- **WHEN** a client creates a workout on 2026-12-23 with current date 2026-12-23
- **THEN** it is created

#### Scenario: Create in the past rejected
- **WHEN** a client creates a workout on 2026-12-22 with current date 2026-12-23
- **THEN** the service answers with a validation error and nothing is created

#### Scenario: Move into the past rejected
- **WHEN** a client changes a workout's date from 2026-12-24 to 2026-12-22 with current date 2026-12-23
- **THEN** the service answers with a validation error and the workout stays on 2026-12-24

#### Scenario: Past workout not editable
- **WHEN** a client renames a workout dated 2026-12-21 with current date 2026-12-23
- **THEN** the service answers with a validation error and the workout is unchanged

#### Scenario: Current date missing
- **WHEN** a client creates or updates a workout without a current date
- **THEN** the service answers with a validation error and nothing changes

### Requirement: Activity references in the week view
Each activity in the week view, fulfilling or unplanned, SHALL carry its ID, name, effective sport, start time, moving time, distance (or none), load, load method, and effective RPE and feel (user value, else source value, else none) as in activity-feedback.

#### Scenario: Activity with feedback
- **WHEN** a run of 12100 m has user RPE 7 and source feel 4 converted
- **THEN** its week view entry holds distance 12100, RPE 7 and feel 4

#### Scenario: Activity without feedback
- **WHEN** an indoor ride has no distance and no RPE or feel at any source
- **THEN** its week view entry holds no distance, RPE or feel
