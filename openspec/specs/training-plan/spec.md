# training-plan Specification

## Purpose

Holds the athlete's planned workouts, estimates their duration and load from intervals.icu workout text, compares them with the activities actually done, and serves a week view with planned vs done totals and the projected fitness, fatigue and form.

## Requirements

### Requirement: Planned workout records
The service SHALL store planned workouts, each with a local calendar date, a catalog sport, a name of 1 to 200 characters, a description of at most 4000 characters, and an optional manual duration (whole seconds above zero) and manual load (whole number, zero or more).

#### Scenario: Create a planned workout
- **WHEN** a client creates a workout on 2026-12-22 with sport `indoor_ride`, name "Sweet spot" and description "- 10m Z2"
- **THEN** the response holds a new ID and those values, and reading the week of 2026-12-21 lists it on 2026-12-22

#### Scenario: Unknown sport rejected
- **WHEN** a client creates or updates a workout with a sport key that is not in the catalog
- **THEN** the service answers with a validation error and nothing is stored or changed

#### Scenario: Invalid values rejected
- **WHEN** a client sends an empty name, a description over 4000 characters, a manual duration of 0 or a negative manual load
- **THEN** the service answers with a validation error and nothing is stored or changed

### Requirement: Edit and delete planned workouts
A client SHALL be able to replace every field of a planned workout, including its date, and to delete it. Unknown IDs SHALL be answered with 404.

#### Scenario: Move to another day
- **WHEN** a client updates the date of a workout from 2026-12-22 to 2026-12-24
- **THEN** the week view lists it on 2026-12-24 and no longer on 2026-12-22

#### Scenario: Delete a workout
- **WHEN** a client deletes a planned workout
- **THEN** it is no longer listed in the week view

#### Scenario: Unknown workout
- **WHEN** a client updates or deletes a workout ID that does not exist
- **THEN** the service answers 404 with a JSON error

### Requirement: Plans are independent of sync
Planned workouts SHALL be kept unchanged by syncs, sport mapping changes and rebuilds of normalized data, and SHALL be removed only by the user.

#### Scenario: Sync leaves plans alone
- **WHEN** a sync imports, changes and deletes activities in the week of a planned workout
- **THEN** the planned workout is unchanged

### Requirement: Estimate from workout text
The service SHALL estimate a workout's duration and load from step lines (`- <duration> <target>`) of its description. Durations use `h`, `m` and `s` (e.g. `1h30m`, `90s`). Targets are a percentage, a percentage range (its midpoint) or a zone `Z1`-`Z7`. Load SHALL be the sum over steps of hours times intensity squared times 100, rounded.

#### Scenario: Steps with repeats
- **WHEN** the description is "- 10m Z2", a blank line, a line "3x", "- 4m 95%", "- 2m 55%", a blank line and "- 10m 50%"
- **THEN** the estimate is 2280 s and load 32, and it is complete

#### Scenario: Percentage range
- **WHEN** the description is "- 1h 55-65%"
- **THEN** the estimate is 3600 s and load 36

#### Scenario: Zone intensities
- **WHEN** a step targets a zone
- **THEN** its intensity is 0.50, 0.65, 0.80, 0.95, 1.10, 1.30 or 1.50 for Z1 to Z7

#### Scenario: Labelled repeat block
- **WHEN** the description has a line "Main set 4x" followed by "- 5m 100%" and "- 1m 50%"
- **THEN** both steps count four times, giving 1440 s

### Requirement: Repeat headers start a block
A repeat header (a line ending in `<N>x`, e.g. `3x` or `Main set 4x`) SHALL apply only when it is the first line of the description or follows a blank line, as in intervals.icu. Any other repeat header SHALL be ignored, its steps counted once, and the estimate SHALL list the ignored header lines.

#### Scenario: Repeat header inside a block
- **WHEN** the description is "- 10m Z2", a line "3x", "- 4m 95%", "- 2m 55%", a blank line and "- 10m 50%"
- **THEN** the estimate is 1560 s and load 18, and it lists "3x" as ignored

#### Scenario: Header after a blank line
- **WHEN** a blank line precedes the "3x" line in that description
- **THEN** the estimate is 2280 s and lists no ignored header

#### Scenario: Header after free text
- **WHEN** the description is "Warm up well", a line "2x" and "- 5m Z3"
- **THEN** the estimate is 300 s and lists "2x" as ignored

### Requirement: Partial and missing estimates
Lines that are not step lines or repeat headers SHALL be ignored. A step line without a readable duration or target SHALL mark the estimate incomplete; its duration still counts when readable. A description with no readable step SHALL have no estimate.

#### Scenario: Distance step
- **WHEN** the description is "- 10m Z1" and "- 5km Z3"
- **THEN** the estimate is 600 s and load 4, and it is marked incomplete

#### Scenario: Step without target
- **WHEN** the description is "- 20m easy spin"
- **THEN** the estimate is 1200 s with load 0, and it is marked incomplete

#### Scenario: Free text only
- **WHEN** the description is "Padel with the club, play relaxed"
- **THEN** the workout has no estimated duration and no estimated load

### Requirement: Estimate preview
The service SHALL return the estimate for a given description without storing anything, so the edit form can show it while typing.

#### Scenario: Preview while typing
- **WHEN** a client asks for the estimate of "- 1h Z2"
- **THEN** the response holds 3600 s, load 42 and complete, and no workout is created

### Requirement: Effective planned values
A planned workout's effective duration and load SHALL be its manual value when set, otherwise its estimate, otherwise none. Each workout SHALL report its estimate, manual values and effective values.

#### Scenario: Manual load overrides estimate
- **WHEN** a workout with an estimated load of 32 has a manual load of 45
- **THEN** its effective load is 45 and its estimate is still reported as 32

#### Scenario: Manual duration for free text
- **WHEN** a padel workout with a free-text description has a manual duration of 5400 s
- **THEN** its effective duration is 5400 s and it has no effective load

### Requirement: Matching activities to planned workouts
On each read, an activity SHALL fulfil at most one planned workout, and only one on the same local day whose sport has the same sport family as the activity's effective sport. When several pairings are possible, the same sport SHALL be preferred, then the closest duration.

#### Scenario: Same day, same family
- **WHEN** an `indoor_ride` is planned on 2026-12-22 and a `ride` activity starts on 2026-12-22 local time
- **THEN** the activity fulfils the planned workout

#### Scenario: Different family does not match
- **WHEN** a `run` is planned on 2026-12-22 and only a `ride` activity is done that day
- **THEN** the planned workout has no activity and the ride is reported as unplanned

#### Scenario: Two workouts, two activities
- **WHEN** a 30-minute and a 90-minute `run` are planned on one day and runs of 85 and 35 minutes are done that day
- **THEN** the 85-minute run fulfils the 90-minute workout and the 35-minute run the 30-minute workout

#### Scenario: Override changes the match
- **WHEN** a `Run` activity that fulfilled a planned `run` has its sport overridden to `padel`
- **THEN** the next read reports the planned run without an activity and the activity as unplanned

### Requirement: Planned workout status
Each planned workout SHALL report a status, given the client's current date: `done` when fulfilled and the activity's moving time is within 20% of the effective duration or no effective duration exists; `modified` when fulfilled outside that margin; `skipped` when not fulfilled and its day is before the current date; `planned` otherwise.

#### Scenario: Done within margin
- **WHEN** a workout with an effective duration of 3600 s is fulfilled by an activity with 3300 s moving time
- **THEN** its status is `done`

#### Scenario: Modified outside margin
- **WHEN** a workout with an effective duration of 3600 s is fulfilled by an activity with 2400 s moving time
- **THEN** its status is `modified`

#### Scenario: Skipped in the past
- **WHEN** a workout on 2026-12-21 has no activity and the current date is 2026-12-22
- **THEN** its status is `skipped`

#### Scenario: Still planned today
- **WHEN** a workout on the current date has no activity yet
- **THEN** its status is `planned`

### Requirement: Week view API
The service SHALL return, for a week given by its Monday and the client's current date, the seven days Monday to Sunday, each with its planned workouts (values, status, fulfilling activity), its unplanned activities, and the day's load and projected form. A date that is not a Monday SHALL be rejected.

#### Scenario: Week with plans and activities
- **WHEN** a client requests the week of 2026-12-21 with current date 2026-12-23
- **THEN** the response holds 7 days from 2026-12-21 to 2026-12-27, each with its planned workouts, their statuses and the unplanned activities

#### Scenario: Not a Monday
- **WHEN** a client requests the week of 2026-12-22
- **THEN** the service answers with a validation error

### Requirement: Planned vs done totals
The week view SHALL report the week's planned time and load (sum of effective values of its planned workouts) and done time and load (moving time and load of all its activities, planned or not, as in the weekly totals of training-load).

#### Scenario: Totals of a week
- **WHEN** a week plans 3600 s with load 50 and 5400 s with load 70, and holds one fulfilling activity of 3300 s with load 45 and one unplanned activity of 1800 s with load 20
- **THEN** planned is 9000 s and load 120, done is 5100 s and load 65

### Requirement: Projected form
For each day of the week the service SHALL report CTL, ATL and TSB as defined by training-load. Days before the current date use done loads only. From the current date on, the daily load SHALL be the done load plus the effective loads of that day's workouts with status `planned`, and those days SHALL be marked as projected.

#### Scenario: Rest of week projected
- **WHEN** the current date is Wednesday and Thursday has a planned workout with effective load 80
- **THEN** Monday and Tuesday are not projected, Wednesday to Sunday are projected, and Thursday's daily load is 80

#### Scenario: Done workout is not counted twice
- **WHEN** today's planned workout with load 60 is already done by an activity with load 55
- **THEN** today's daily load is 55

#### Scenario: Future week builds on plans before it
- **WHEN** the client requests next week and the rest of the current week has planned workouts
- **THEN** next week's projection starts from the CTL and ATL that include those planned loads

#### Scenario: Past week
- **WHEN** the client requests a week that ended before the current date
- **THEN** no day is projected and the values equal the daily series of training-load for those days
