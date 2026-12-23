# training-plan Specification

## Purpose

Planned workouts: storage, duration/load estimates from intervals.icu workout text, matching with done activities, and a week view with planned vs done totals and projected form.

## Requirements

### Requirement: Planned workout records
The service SHALL store planned workouts with a local date, a catalog sport, a name of 1-200 characters, a description of at most 4000 characters, and optional manual duration (whole seconds above zero) and manual load (whole number, zero or more).

#### Scenario: Create a planned workout
- **WHEN** a client creates a workout on 2026-12-22 with sport `indoor_ride`, name "Sweet spot" and description "- 10m Z2"
- **THEN** the response holds a new ID and those values, and the week of 2026-12-21 lists it on 2026-12-22

#### Scenario: Unknown sport rejected
- **WHEN** a client creates or updates a workout with a sport key not in the catalog
- **THEN** the service answers with a validation error and nothing changes

#### Scenario: Invalid values rejected
- **WHEN** a client sends an empty name, a description over 4000 characters, manual duration 0 or a negative manual load
- **THEN** the service answers with a validation error and nothing changes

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

### Requirement: Plans are independent of sync
Planned workouts SHALL be unchanged by syncs, mapping changes and rebuilds, and removed only by the user.

#### Scenario: Sync leaves plans alone
- **WHEN** a sync imports, changes and deletes activities in a planned workout's week
- **THEN** the workout is unchanged

### Requirement: Estimate from workout text
The service SHALL estimate duration and load from the description's step lines (`- <duration> <target>`). Durations use `h`, `m`, `s` (e.g. `1h30m`, `90s`); targets are a percentage, a percentage range (midpoint) or a zone `Z1`-`Z7`. Load SHALL be the sum over steps of hours × intensity² × 100, rounded.

#### Scenario: Steps with repeats
- **WHEN** the description is "- 10m Z2", blank, "3x", "- 4m 95%", "- 2m 55%", blank, "- 10m 50%"
- **THEN** the estimate is 2280 s and load 32, complete

#### Scenario: Percentage range
- **WHEN** the description is "- 1h 55-65%"
- **THEN** the estimate is 3600 s and load 36

#### Scenario: Zone intensities
- **WHEN** a step targets a zone
- **THEN** its intensity is 0.50, 0.65, 0.80, 0.95, 1.10, 1.30 or 1.50 for Z1 to Z7

#### Scenario: Labelled repeat block
- **WHEN** the description has "Main set 4x" followed by "- 5m 100%" and "- 1m 50%"
- **THEN** both steps count four times, giving 1440 s

### Requirement: Repeat headers start a block
A repeat header (a line ending in `<N>x`, e.g. `3x`, `Main set 4x`) SHALL apply only as the first line or after a blank line, as in intervals.icu. Any other repeat header SHALL be ignored (its steps counted once) and listed by the estimate as ignored.

#### Scenario: Repeat header inside a block
- **WHEN** the description is "- 10m Z2", "3x", "- 4m 95%", "- 2m 55%", blank, "- 10m 50%"
- **THEN** the estimate is 1560 s and load 18 and lists "3x" as ignored

#### Scenario: Header after a blank line
- **WHEN** a blank line precedes "3x" in that description
- **THEN** the estimate is 2280 s with no ignored header

#### Scenario: Header after free text
- **WHEN** the description is "Warm up well", "2x", "- 5m Z3"
- **THEN** the estimate is 300 s and lists "2x" as ignored

### Requirement: Partial and missing estimates
Lines that are neither step lines nor repeat headers SHALL be ignored. A step without a readable duration or target SHALL mark the estimate incomplete (a readable duration still counts). Without any readable step there SHALL be no estimate.

#### Scenario: Distance step
- **WHEN** the description is "- 10m Z1" and "- 5km Z3"
- **THEN** the estimate is 600 s and load 4, incomplete

#### Scenario: Step without target
- **WHEN** the description is "- 20m easy spin"
- **THEN** the estimate is 1200 s with load 0, incomplete

#### Scenario: Free text only
- **WHEN** the description is "Padel with the club, play relaxed"
- **THEN** there is no estimated duration or load

### Requirement: Estimate preview
The service SHALL return the estimate for a given description without storing anything.

#### Scenario: Preview while typing
- **WHEN** a client asks for the estimate of "- 1h Z2"
- **THEN** the response holds 3600 s, load 42 and complete, and no workout is created

### Requirement: Effective planned values
Effective duration and load SHALL be the manual value if set, else the estimate, else none. Each workout SHALL report its estimate, manual and effective values.

#### Scenario: Manual load overrides estimate
- **WHEN** a workout with estimated load 32 has manual load 45
- **THEN** its effective load is 45 and its estimate is still 32

#### Scenario: Manual duration for free text
- **WHEN** a free-text padel workout has manual duration 5400 s
- **THEN** its effective duration is 5400 s and it has no effective load

### Requirement: Matching activities to planned workouts
On each read, an activity SHALL fulfil at most one workout, on the same local day and of the same sport family as its effective sport, preferring the same sport, then the closest duration.

#### Scenario: Same day, same family
- **WHEN** an `indoor_ride` is planned on 2026-12-22 and a `ride` starts that day
- **THEN** the ride fulfils the workout

#### Scenario: Different family does not match
- **WHEN** a `run` is planned on 2026-12-22 and only a `ride` is done that day
- **THEN** the workout has no activity and the ride is unplanned

#### Scenario: Two workouts, two activities
- **WHEN** a 30-minute and a 90-minute `run` are planned and runs of 85 and 35 minutes are done that day
- **THEN** the 85-minute run fulfils the 90-minute workout and the 35-minute run the 30-minute one

#### Scenario: Override changes the match
- **WHEN** a `Run` that fulfilled a planned `run` is overridden to `padel`
- **THEN** the next read reports the run workout without activity and the activity as unplanned

### Requirement: Planned workout status
Given the client's current date, each workout SHALL report: `done` when fulfilled with moving time within 20% of the effective duration (or no effective duration); `modified` when fulfilled outside that margin; `skipped` when unfulfilled on a past day; `planned` otherwise.

#### Scenario: Done within margin
- **WHEN** a 3600 s workout is fulfilled by 3300 s moving time
- **THEN** its status is `done`

#### Scenario: Modified outside margin
- **WHEN** a 3600 s workout is fulfilled by 2400 s moving time
- **THEN** its status is `modified`

#### Scenario: Skipped in the past
- **WHEN** a workout on 2026-12-21 has no activity and the current date is 2026-12-22
- **THEN** its status is `skipped`

#### Scenario: Still planned today
- **WHEN** a workout on the current date has no activity yet
- **THEN** its status is `planned`

### Requirement: Week view API
The service SHALL return, for a week given by its Monday and the client's current date, the seven days with their workouts (values, status, fulfilling activity), unplanned activities, daily load and projected form. A non-Monday date SHALL be rejected.

#### Scenario: Week with plans and activities
- **WHEN** a client requests the week of 2026-12-21 with current date 2026-12-23
- **THEN** the response holds 2026-12-21 to 2026-12-27, each with its workouts, statuses and unplanned activities

#### Scenario: Not a Monday
- **WHEN** a client requests the week of 2026-12-22
- **THEN** the service answers with a validation error

### Requirement: Planned vs done totals
The week view SHALL report planned time and load (sum of effective values) and done time and load (moving time and load of all its activities, as in training-load weekly totals).

#### Scenario: Totals of a week
- **WHEN** a week plans 3600 s / load 50 and 5400 s / load 70, and has a fulfilling activity of 3300 s / 45 and an unplanned one of 1800 s / 20
- **THEN** planned is 9000 s / 120 and done 5100 s / 65

### Requirement: Projected form
Each day of the week SHALL report CTL, ATL and TSB as in training-load. Days before the current date use done loads only; from the current date on, the daily load SHALL be the done load plus the effective loads of that day's `planned` workouts, and those days SHALL be marked projected.

#### Scenario: Rest of week projected
- **WHEN** today is Wednesday and Thursday has a planned workout with load 80
- **THEN** Monday and Tuesday are not projected, Wednesday to Sunday are, and Thursday's daily load is 80

#### Scenario: Done workout is not counted twice
- **WHEN** today's workout with load 60 is done by an activity with load 55
- **THEN** today's daily load is 55

#### Scenario: Future week builds on plans before it
- **WHEN** the client requests next week and the rest of this week has planned workouts
- **THEN** next week's projection starts from CTL and ATL including those planned loads

#### Scenario: Past week
- **WHEN** the client requests a week that ended before the current date
- **THEN** no day is projected and the values equal the training-load daily series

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
