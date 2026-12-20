# plan-push Specification

## Purpose

Sends the athlete's planned workouts one way to intervals.icu as calendar workouts, on explicit request and one week at a time, so intervals.icu can deliver them to the watch or the indoor trainer app.

## Requirements

### Requirement: Push a week on request
The service SHALL send a week's planned workouts to intervals.icu only when a client requests a push of that week. Creating, editing, moving or deleting planned workouts SHALL NOT send any request to intervals.icu.

#### Scenario: Editing makes no request
- **WHEN** a client creates, updates and deletes planned workouts
- **THEN** no request is sent to intervals.icu

#### Scenario: Push sends the week
- **WHEN** a client pushes the week of 2026-12-21 holding three planned workouts never pushed before
- **THEN** three WORKOUT events are created in intervals.icu, one per workout, and no workout of another week is sent

### Requirement: Event content
Each pushed workout SHALL become an intervals.icu WORKOUT event on its local date (all day), with its name, its description as workout text, the intervals.icu activity type of its sport, the indoor flag when its sport is indoor, and its manual duration and load when set.

#### Scenario: Indoor ride
- **WHEN** an `indoor_ride` workout named "Sweet spot" with description "- 10m Z2" on 2026-12-22 is pushed
- **THEN** the event has category WORKOUT, start 2026-12-22T00:00:00, type `VirtualRide`, name "Sweet spot", that description and the indoor flag set

#### Scenario: Manual values sent
- **WHEN** a padel workout with manual duration 5400 s and no manual load is pushed
- **THEN** the event has type `Padel` and a moving time of 5400 s, and carries no training load

### Requirement: Only changes are sent
A push SHALL create events for workouts never pushed, update the event of a workout changed since its last push (including a new date), delete the event of a workout deleted since its last push, and send nothing for workouts unchanged since their last push.

#### Scenario: Second push without changes
- **WHEN** a week is pushed twice without edits in between
- **THEN** the second push sends no request to intervals.icu

#### Scenario: Moved workout
- **WHEN** a pushed workout is moved from 2026-12-22 to 2026-12-24 and the week is pushed again
- **THEN** its existing event is updated to 2026-12-24 and no new event is created

#### Scenario: Deleted workout
- **WHEN** a pushed workout is deleted and its week is pushed again
- **THEN** its event is deleted in intervals.icu

#### Scenario: Moved to another week
- **WHEN** a pushed workout is moved from the week of 2026-12-21 to 2026-12-29 and the week of 2026-12-21 is pushed
- **THEN** its event is left unchanged until the week of 2026-12-28 is pushed, which updates it to 2026-12-29

### Requirement: Only own events are touched
The service SHALL update or delete only events it created for its own planned workouts. Events created in intervals.icu by other means SHALL never be changed or deleted.

#### Scenario: Foreign event on the same day
- **WHEN** intervals.icu holds a workout created there by hand on 2026-12-22 and that week is pushed
- **THEN** that event receives no request

### Requirement: Events removed at the source
When the event of a pushed workout no longer exists in intervals.icu, a push that updates the workout SHALL create a new event for it, and a push that deletes it SHALL count the deletion as done.

#### Scenario: Event deleted by hand, workout changed
- **WHEN** the event of a pushed workout was deleted in intervals.icu, the workout is renamed and the week is pushed
- **THEN** a new event is created for it and the workout is recorded as pushed

#### Scenario: Event deleted by hand, workout deleted
- **WHEN** the event of a pushed workout was deleted in intervals.icu, the workout is deleted locally and the week is pushed
- **THEN** the push succeeds and nothing is pending for that workout

### Requirement: Push state of a week
The week view SHALL report the week's push state: `empty` when it has no planned workouts and nothing to delete, `pushed` when every workout is unchanged since its last push and nothing is to be deleted, `not_pushed` otherwise. It SHALL also report the time of the week's last successful push.

#### Scenario: Edit after push
- **WHEN** a week is pushed and one of its workouts is then renamed
- **THEN** the week reports `not_pushed`

#### Scenario: Deletion pending
- **WHEN** the only workout of a pushed week is deleted
- **THEN** the week reports `not_pushed` until it is pushed again, then `empty`

#### Scenario: Pushed week
- **WHEN** a push of a week completes without errors
- **THEN** the week reports `pushed` and the time of that push

### Requirement: Push failures
A push SHALL be refused, sending nothing, when intervals.icu credentials are not configured. When single requests fail, the workouts sent successfully SHALL be recorded as pushed, the others SHALL stay pending, and the response SHALL report the failure. Rejected credentials SHALL stop the push and be reported as an authentication error.

#### Scenario: Not configured
- **WHEN** a client pushes a week while no intervals.icu credentials are configured
- **THEN** the service answers with an error saying sync is not configured and the week stays `not_pushed`

#### Scenario: One workout fails
- **WHEN** a week with three new workouts is pushed and intervals.icu rejects the second one
- **THEN** the first and third are recorded as pushed, the second stays pending, the week reports `not_pushed` and the response names the failed workout

#### Scenario: Credentials rejected
- **WHEN** intervals.icu rejects the credentials during a push
- **THEN** the push stops, the response reports an authentication error and no further request is sent

### Requirement: Push requests follow the sync rules
Push requests SHALL share the request rate limit and backoff of the sync, and SHALL NOT reveal the API key in responses or logs.

#### Scenario: Rate limited during push
- **WHEN** intervals.icu answers a push request with a rate-limit response
- **THEN** the service waits and retries that request, and the push completes

#### Scenario: Failed push request logged without the key
- **WHEN** a push request fails and the failure is logged
- **THEN** the log entry contains no part of the API key or the authorization header
