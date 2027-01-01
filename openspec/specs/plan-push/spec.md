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

### Requirement: Event content from steps
Each pushed workout SHALL become an all-day WORKOUT event on its local date with its name, a description made of its note and its steps as workout text, the intervals.icu type of its sport and the indoor flag for indoor sports. Duration and load SHALL NOT be sent; intervals.icu computes them from the text.

#### Scenario: Indoor ride
- **WHEN** an `indoor_ride` workout "Sweet spot" with note "Keep cadence high" and one 10-minute interval step at power zone 2 on 2026-12-22 is pushed
- **THEN** the event has category WORKOUT, start 2026-12-22T00:00:00, type `VirtualRide`, that name, description "Keep cadence high", blank line, "- Interval 10m Z2 intensity=interval", the indoor flag, and no moving time or training load

#### Scenario: Workout without steps
- **WHEN** a padel workout with note "Club night" and no steps is pushed
- **THEN** the event has type `Padel`, description "Club night", and no moving time or training load

### Requirement: Workout text from steps
Each step SHALL become one line "- <cue> <length> <target> intensity=<type>". The cue is Warm up, Interval, Rest, Cool down or Other; an Other step has no ` intensity=` part. Time is written as h/m/s, distance in km when whole kilometers and in mtr otherwise, and a lap length as its planned time followed by "press lap". A repeat SHALL become a blank line, "<count>x", its step lines and a blank line.

#### Scenario: Intervals run
- **WHEN** a run has 15 min HR zone 1, a repeat 10x of 1000 m at 3:30/km and 2 min HR zone 1, and 15 min HR zone 1
- **THEN** the steps text is "- Warm up 15m Z1 HR intensity=warmup", blank, "10x", "- Interval 1km 3:30/km Pace intensity=interval", "- Rest 2m Z1 HR intensity=rest", blank, "- Cool down 15m Z1 HR intensity=cooldown"

#### Scenario: Other step
- **WHEN** a run has a 5 min step of type other at heart-rate zone 2
- **THEN** its line is "- Other 5m Z2 HR"

#### Scenario: Targets written
- **WHEN** steps target power zone 3, power 200-240 W, heart rate 150-160 bpm, pace zone 2 and a pace range 3:35 to 3:25 per km
- **THEN** their targets read "Z3", "200-240w", "150-160bpm HR", "Z2 Pace" and "3:35-3:25/km Pace"

#### Scenario: Lap step
- **WHEN** a warm-up until lap, planned at 10 min, targets heart-rate zone 1
- **THEN** its line is "- Warm up 10m press lap Z1 HR intensity=warmup"

#### Scenario: Swim pace
- **WHEN** a swim interval of 100 m targets 1:45 per 100 m
- **THEN** its line is "- Interval 100mtr 1:45/100m Pace intensity=interval"

#### Scenario: Steady step
- **WHEN** a steady run is one 45 min warm-up at heart-rate zone 2
- **THEN** its line is "- Warm up 45m Z2 HR intensity=warmup"

### Requirement: Open top zone sent as its lower bound
A zone target whose zone has no upper bound in the athlete's zones SHALL be written as that zone's lower bound as an absolute target, so devices do not aim at an arbitrary middle of an open range. Without known zones the zone SHALL be written as a zone.

#### Scenario: Power zone 7
- **WHEN** an interval targets power zone 7 and the ride power zone 7 starts at 301 W with no upper bound
- **THEN** its target reads "301w"

#### Scenario: Zones unknown
- **WHEN** an interval targets power zone 7 and no ride power zones are known
- **THEN** its target reads "Z7"

### Requirement: Note never read as steps
In the description the note SHALL come first, followed by a blank line and the steps text when there are steps. A note line starting with "-" SHALL have that dash replaced by "•", and a note line ending in "<N>x" SHALL get a trailing ".", so intervals.icu never reads the note as steps or repeats.

#### Scenario: Note with a dash line
- **WHEN** the note is "Plan:", "- easy first half" and "Main 3x"
- **THEN** the description starts with "Plan:", "• easy first half" and "Main 3x."

#### Scenario: Steps without note
- **WHEN** a workout has steps and an empty note
- **THEN** the description is the steps text only

### Requirement: Edits during a push
A push SHALL record what it sent, not what is stored by the time the answer arrives, and SHALL NOT keep other saves waiting for intervals.icu.

#### Scenario: Workout changed while it is sent
- **WHEN** a workout is renamed after its request was sent and before the answer arrives
- **THEN** the rename is kept and the week reports `not_pushed`

#### Scenario: Workout deleted while it is created
- **WHEN** a never-pushed workout is deleted while its event is being created
- **THEN** no event of it stays in intervals.icu

### Requirement: Push only in production
A push SHALL be refused, sending nothing, when the service does not run in production mode. Reading from intervals.icu SHALL work in every mode.

#### Scenario: Push from a development instance
- **WHEN** a client pushes a week, over the API or MCP, to a service in development mode with credentials configured
- **THEN** no request is sent, the week stays `not_pushed` and the error says that pushing works only in production

#### Scenario: Sync from a development instance
- **WHEN** a service in development mode has credentials configured
- **THEN** it syncs activities and wellness as usual

### Requirement: Past workouts are not sent
A push SHALL NOT create an event for a workout dated before the current date. Changes and deletions of workouts already sent SHALL still be sent.

#### Scenario: Imported week
- **WHEN** a client pushes a past week whose workouts were never sent
- **THEN** no request is sent to intervals.icu

#### Scenario: Rest of the week
- **WHEN** a week is pushed on Wednesday with never-sent workouts on Monday and Thursday
- **THEN** an event is created for Thursday only
