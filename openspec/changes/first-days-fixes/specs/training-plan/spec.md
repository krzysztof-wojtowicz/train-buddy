# Spec Delta

## ADDED Requirements

### Requirement: Note of a past workout
The service SHALL let a client change the note alone, at most 4000 characters, of a workout of any date. A note changed on a past workout SHALL NOT mark it as changed since the last push.

#### Scenario: Reason for skipping
- **WHEN** a client sets the note "Ill" on a workout dated before the current date
- **THEN** the note is stored and every other value is unchanged

#### Scenario: Stays in the app
- **WHEN** the note of a pushed workout is changed after its date
- **THEN** its week has nothing to push

## MODIFIED Requirements

### Requirement: Planning only forward
Creating and updating a workout SHALL take the client's current date. The service SHALL reject with a validation error, changing nothing, a create dated before it, an update setting a date before it, and any update of a workout whose stored date is before it, its note aside (Note of a past workout).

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
