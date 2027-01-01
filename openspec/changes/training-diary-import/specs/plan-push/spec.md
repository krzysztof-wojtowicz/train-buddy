# Spec Delta

## ADDED Requirements

### Requirement: Past workouts are not sent
A push SHALL NOT create an event for a workout dated before the current date. Changes and deletions of workouts already sent SHALL still be sent.

#### Scenario: Imported week
- **WHEN** a client pushes a past week whose workouts were never sent
- **THEN** no request is sent to intervals.icu

#### Scenario: Rest of the week
- **WHEN** a week is pushed on Wednesday with never-sent workouts on Monday and Thursday
- **THEN** an event is created for Thursday only

## MODIFIED Requirements

### Requirement: Push state of a week
The week view SHALL report the push state: `not_pushed` when a push would send something, otherwise `pushed` when the week has a workout that was sent, otherwise `empty`, plus the time of the last successful push.

#### Scenario: Edit after push
- **WHEN** a pushed week has a workout renamed
- **THEN** it reports `not_pushed`

#### Scenario: Deletion pending
- **WHEN** the only workout of a pushed week is deleted
- **THEN** it reports `not_pushed` until pushed again, then `empty`

#### Scenario: Pushed week
- **WHEN** a push completes without errors
- **THEN** the week reports `pushed` and the push time

#### Scenario: Past week never sent
- **WHEN** a past week has workouts that were never sent
- **THEN** it reports `empty`
