# plan-push Specification

## Purpose

One-way push of planned workouts to intervals.icu calendar workouts, on request and one week at a time, so intervals.icu can deliver them to the watch or trainer app.

## Requirements

### Requirement: Push a week on request
The service SHALL send a week's planned workouts to intervals.icu only when a client requests a push of that week. Creating, editing, moving or deleting workouts SHALL NOT send any request.

#### Scenario: Editing makes no request
- **WHEN** a client creates, updates and deletes planned workouts
- **THEN** no request is sent to intervals.icu

#### Scenario: Push sends the week
- **WHEN** a client pushes the week of 2026-12-21 with three never-pushed workouts
- **THEN** three WORKOUT events are created, one per workout, and nothing from another week is sent

### Requirement: Event content
Each pushed workout SHALL become an all-day WORKOUT event on its local date with its name, description as workout text, the intervals.icu type of its sport, the indoor flag for indoor sports, and its manual duration and load when set.

#### Scenario: Indoor ride
- **WHEN** an `indoor_ride` workout "Sweet spot" with description "- 10m Z2" on 2026-12-22 is pushed
- **THEN** the event has category WORKOUT, start 2026-12-22T00:00:00, type `VirtualRide`, that name and description, and the indoor flag

#### Scenario: Manual values sent
- **WHEN** a padel workout with manual duration 5400 s and no manual load is pushed
- **THEN** the event has type `Padel`, moving time 5400 s and no training load

### Requirement: Only changes are sent
A push SHALL create events for never-pushed workouts, update events of workouts changed since their last push (date included), delete events of workouts deleted since, and send nothing for unchanged ones.

#### Scenario: Second push without changes
- **WHEN** a week is pushed twice without edits
- **THEN** the second push sends no request

#### Scenario: Moved workout
- **WHEN** a pushed workout moves from 2026-12-22 to 2026-12-24 and the week is pushed again
- **THEN** its event is updated to 2026-12-24 and no new event is created

#### Scenario: Deleted workout
- **WHEN** a pushed workout is deleted and its week pushed again
- **THEN** its event is deleted in intervals.icu

#### Scenario: Moved to another week
- **WHEN** a pushed workout moves from the week of 2026-12-21 to 2026-12-29 and the week of 2026-12-21 is pushed
- **THEN** its event is unchanged until the week of 2026-12-28 is pushed, which updates it to 2026-12-29

### Requirement: Only own events are touched
The service SHALL update or delete only events it created for its own workouts, never events created by other means.

#### Scenario: Foreign event on the same day
- **WHEN** intervals.icu holds a hand-made workout on 2026-12-22 and that week is pushed
- **THEN** that event receives no request

### Requirement: Events removed at the source
When a pushed workout's event no longer exists in intervals.icu, a push updating the workout SHALL create a new event, and a push deleting it SHALL count the deletion as done.

#### Scenario: Event deleted by hand, workout changed
- **WHEN** the event was deleted in intervals.icu, the workout renamed and the week pushed
- **THEN** a new event is created and the workout is recorded as pushed

#### Scenario: Event deleted by hand, workout deleted
- **WHEN** the event was deleted in intervals.icu, the workout deleted locally and the week pushed
- **THEN** the push succeeds and nothing is pending for it

### Requirement: Push state of a week
The week view SHALL report the push state: `empty` with no workouts and nothing to delete, `pushed` when all workouts are unchanged since their last push and nothing is to delete, `not_pushed` otherwise, plus the time of the last successful push.

#### Scenario: Edit after push
- **WHEN** a pushed week has a workout renamed
- **THEN** it reports `not_pushed`

#### Scenario: Deletion pending
- **WHEN** the only workout of a pushed week is deleted
- **THEN** it reports `not_pushed` until pushed again, then `empty`

#### Scenario: Pushed week
- **WHEN** a push completes without errors
- **THEN** the week reports `pushed` and the push time

### Requirement: Push failures
A push SHALL be refused, sending nothing, without configured credentials. When single requests fail, successful workouts SHALL be recorded as pushed, the others stay pending, and the response SHALL report the failure. Rejected credentials SHALL stop the push as an authentication error.

#### Scenario: Not configured
- **WHEN** a client pushes a week without credentials configured
- **THEN** the service answers with a "sync not configured" error and the week stays `not_pushed`

#### Scenario: One workout fails
- **WHEN** a week with three new workouts is pushed and intervals.icu rejects the second
- **THEN** the first and third are recorded as pushed, the second stays pending, the week reports `not_pushed` and the response names the failed workout

#### Scenario: Credentials rejected
- **WHEN** intervals.icu rejects the credentials during a push
- **THEN** the push stops with an authentication error and no further request is sent

### Requirement: Push requests follow the sync rules
Push requests SHALL share the sync's rate limit and backoff and SHALL NOT reveal the API key in responses or logs.

#### Scenario: Rate limited during push
- **WHEN** a push request gets a rate-limit response
- **THEN** the service waits, retries it and the push completes

#### Scenario: Failed push request logged without the key
- **WHEN** a failed push request is logged
- **THEN** the entry contains no part of the key or the authorization header
