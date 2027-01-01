# training-plan Specification

## Purpose

Planned workouts: storage, duration/load estimates from intervals.icu workout text, matching with done activities, and a week view with planned vs done totals and projected form.

## Requirements

### Requirement: Planned workout records
The service SHALL store planned workouts with a local date, a catalog sport, a name of 1-200 characters, a note of at most 4000 characters and a list of steps (possibly empty). Duration and load SHALL NOT be entered by hand.

#### Scenario: Create a planned workout
- **WHEN** a client creates a workout on 2026-12-22 with sport `indoor_ride`, name "Sweet spot", note "Keep cadence high" and one 10-minute interval step at zone 2 power
- **THEN** the response holds a new ID and those values, and the week of 2026-12-21 lists it on 2026-12-22

#### Scenario: Unknown sport rejected
- **WHEN** a client creates or updates a workout with a sport key not in the catalog
- **THEN** the service answers with a validation error and nothing changes

#### Scenario: Invalid values rejected
- **WHEN** a client sends an empty name or a note over 4000 characters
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

### Requirement: Estimate preview
The service SHALL return the estimate for a given sport and list of steps without storing anything.

#### Scenario: Preview while typing
- **WHEN** a client asks for the estimate of an `indoor_ride` with one 1-hour step at zone 2 power
- **THEN** the response holds 3600 s, load 42, complete and one segment, and no workout is created

### Requirement: Matching activities to planned workouts
On each read, an activity SHALL fulfil at most one workout, on the same local day and of the same sport family as its effective sport, unless the user chose otherwise (Workout chosen for an activity). Recordings of at least 5 min SHALL be preferred over shorter ones, then the same sport, then the closest duration, or the longest activity for a workout without a duration.

#### Scenario: Same day, same family
- **WHEN** an `indoor_ride` is planned on 2026-12-22 and a `ride` starts that day
- **THEN** the ride fulfils the workout

#### Scenario: Different family does not match
- **WHEN** a `run` is planned on 2026-12-22 and only a `ride` is done that day
- **THEN** the workout has no activity and the ride is unplanned

#### Scenario: Two workouts, two activities
- **WHEN** a 30-minute and a 90-minute `run` are planned and runs of 85 and 35 minutes are done that day
- **THEN** the 85-minute run fulfils the 90-minute workout and the 35-minute run the 30-minute one

#### Scenario: Workout without a duration
- **WHEN** a race without steps is planned as `run` and runs of 15, 50 and 7 minutes are done that day
- **THEN** the 50-minute run fulfils it

#### Scenario: Scrap of a recording
- **WHEN** a 50-minute `run` is planned and a `run` of 1 minute and a `trail_run` of 50 minutes are done that day
- **THEN** the trail run fulfils it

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

### Requirement: Activity references in the week view
Each activity in the week view, fulfilling or unplanned, SHALL carry its ID, name, effective sport, start time, moving time, distance (or none), load, load method, effective RPE and feel (user value, else source value, else none) as in activity-feedback, and its profile (activity-segments / Activity profile). A fulfilling activity SHALL also carry its plan match score and whether it is approximate, or none.

#### Scenario: Activity with feedback
- **WHEN** a run of 12100 m has user RPE 7 and source feel 4 converted
- **THEN** its week view entry holds distance 12100, RPE 7 and feel 4

#### Scenario: Activity without feedback
- **WHEN** an indoor ride has no distance and no RPE or feel at any source
- **THEN** its week view entry holds no distance, RPE or feel

#### Scenario: Profile and match in the week view
- **WHEN** a ride with 10 device segments fulfils a workout with a paired score of 92
- **THEN** its week view entry holds a profile of 10 segments and score 92, not approximate

#### Scenario: Unplanned activity has no match
- **WHEN** an activity fulfils no workout
- **THEN** its week view entry holds its profile and no score

### Requirement: Planned values from the estimate
Effective duration and load SHALL be the estimate's values, or none without an estimate. Each workout SHALL report its estimate and its effective values.

#### Scenario: Estimate is effective
- **WHEN** a workout's steps estimate to 2280 s and load 32
- **THEN** its effective duration is 2280 s and its effective load is 32

#### Scenario: No steps, no values
- **WHEN** a padel workout has no steps
- **THEN** it has no effective duration and no effective load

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

### Requirement: Step targets
A target SHALL be heart rate as a zone or beats per minute; pace as a zone or an absolute pace; or power as a zone or watts. A zone SHALL be a single zone 1-7. An absolute target SHALL be a single value or a low-high range. Absolute pace is stored as speed in m/s.

#### Scenario: Pace range
- **WHEN** a client saves an interval with an absolute pace range from 3:35 to 3:25 per km
- **THEN** the step returns that range as speeds 4.651 and 4.878 m/s

#### Scenario: Invalid target rejected
- **WHEN** a client saves a percent target, zone 8, a zone range or a range whose low is above its high
- **THEN** the service answers with a validation error and nothing changes

### Requirement: Estimate from steps
The estimate SHALL expand repeats and sum each step's duration. The duration is the length for time steps and the planned time for lap steps. For distance steps it is the length divided by the target's speed: the absolute pace, the middle of the pace zone, or else the average speed of the sport family; for an interval without a target the threshold pace when it is known. Load SHALL be the sum over steps of hours x intensity squared x 100, rounded once at the end.

#### Scenario: Steps with repeats
- **WHEN** the steps are 10 min zone 2, a repeat 3x of 4 min at zone 4 and 2 min at zone 1, and 10 min at zone 1, all power
- **THEN** the estimate is 2280 s and load 32, complete

#### Scenario: Distance at an absolute pace
- **WHEN** a run has 15 min HR zone 1, a repeat 10x of 1000 m at 3:30/km and 2 min HR zone 1, and 15 min HR zone 1, with threshold pace 4:00/km
- **THEN** the estimate is 5100 s and load 97, complete

#### Scenario: Distance at a heart-rate target
- **WHEN** a run has 5000 m at HR zone 2 and the run average speed is 2.5 m/s
- **THEN** the step lasts 2000 s and the estimate is complete

#### Scenario: Short repetitions without a pace
- **WHEN** a run has an interval of 300 m without a target, threshold pace 4:00/km and an average speed of 2.5 m/s
- **THEN** the step lasts 72 s

### Requirement: Step intensity
A step's intensity SHALL be: for a zone, 0.50, 0.65, 0.80, 0.95, 1.10, 1.30 or 1.50 for Z1 to Z7; for beats per minute, bpm / LTHR; for watts, watts / FTP; for an absolute pace, its speed / the threshold pace speed. A range SHALL use the mean of its two ends.

#### Scenario: Heart rate in bpm
- **WHEN** a step targets 150-160 bpm and the LTHR is 187
- **THEN** its intensity is 0.83 (rounded)

#### Scenario: Watts with FTP
- **WHEN** a ride step targets 220 W and the FTP is 200 W
- **THEN** its intensity is 1.10

### Requirement: Thresholds from athlete settings
FTP, LTHR, threshold pace, heart-rate zones, power zones and pace zones SHALL come from the athlete's intervals.icu sport settings for the workout's sport family, as stored by the last sync. A value the stored settings do not hold SHALL be taken from the newest visible activity of the family that reports it. The average speed SHALL be the total distance over the total moving time of the family's visible activities in the last 8 weeks. A missing value SHALL leave it unknown.

#### Scenario: Settings win over activities
- **WHEN** the stored run settings hold threshold pace 4:00/km and no run activity reports one
- **THEN** run estimates use 4:00/km

#### Scenario: Newest value wins
- **WHEN** no settings are stored and run activities from 2026-12-01 and 2026-12-20 report threshold pace 4:10/km and 4:00/km
- **THEN** run estimates use 4:00/km

#### Scenario: Other family ignored
- **WHEN** only ride activities report an FTP and a run step targets 300 W
- **THEN** the FTP is unknown for that run

#### Scenario: Average speed of the family
- **WHEN** the runs of the last 8 weeks cover 30 km in 3 h of moving time, and an older run covered 10 km in 2 h
- **THEN** the run average speed is 2.78 m/s

### Requirement: Zones for the builder
The service SHALL return for a sport its family's zones and thresholds: heart-rate zones in bpm, power zones in watts and pace zones as speeds, each with its number and bounds, plus LTHR, FTP and threshold pace. A top zone without an upper bound SHALL be returned with an open upper bound. Unknown zones SHALL be returned as an empty list.

#### Scenario: Ride zones in watts
- **WHEN** the newest ride reports FTP 200 and power zones 55, 75, 90, 105, 120, 150 and 999 percent
- **THEN** zone 2 of a ride spans 111-150 W and zone 7 starts at 301 W with an open upper bound

#### Scenario: No pace zones
- **WHEN** no run reports a threshold pace
- **THEN** the run pace zones are empty

### Requirement: Incomplete estimates
A step whose duration cannot be computed SHALL add no time and no load. A step with no target, or needing an unknown value, SHALL add no load. Either case SHALL mark the estimate incomplete and list each unknown value (`ftp`, `lthr`, `threshold_pace`, `average_speed`) once. Without steps there SHALL be no estimate.

#### Scenario: Pace without threshold
- **WHEN** the intervals run above is estimated with no threshold pace known
- **THEN** the estimate is 5100 s and load 21, incomplete, listing `threshold_pace`

#### Scenario: Distance without speed
- **WHEN** the steps are 10 min power zone 1 and 5000 m at heart-rate zone 3, and the family has no recent activity
- **THEN** the estimate is 600 s and load 4, incomplete, listing `average_speed`

#### Scenario: Step without target
- **WHEN** the only step is 20 min with no target
- **THEN** the estimate is 1200 s with load 0, incomplete

#### Scenario: Lap step
- **WHEN** the steps are a warm-up until lap planned at 10 min at HR zone 1 and 30 min at power zone 2
- **THEN** the estimate is 2400 s and load 25, complete

#### Scenario: No steps
- **WHEN** a padel workout has no steps
- **THEN** there is no estimated duration or load

### Requirement: Profile segments
The estimate SHALL list the expanded steps in order as segments, each with type, duration (or none) and intensity (or none), for drawing the workout profile.

#### Scenario: Segments of a repeat
- **WHEN** the steps are a warm-up, a repeat 3x of interval and rest, and a cool-down
- **THEN** the estimate lists 8 segments: warmup, 3 times interval and rest, cooldown

### Requirement: Text workouts moved to the note
On upgrade, each existing workout's description SHALL become its note and its steps SHALL be empty. Its revision SHALL stay unchanged.

#### Scenario: Description migrated
- **WHEN** a workout with description "- 1h Z2" is upgraded
- **THEN** its note is "- 1h Z2", it has no steps and no estimate

### Requirement: Manual values removed
On upgrade, manual duration and manual load SHALL be dropped from planned workouts and templates. Stored percent targets SHALL become no target, and stored press-lap steps SHALL become lap steps. The revision SHALL stay unchanged.

#### Scenario: Percent target dropped
- **WHEN** a stored step targets 95% power and another is 10 min with press lap set
- **THEN** after the upgrade the first has no target and the second is a lap step

### Requirement: Week range API
For a Monday, a count of 1 to 12 and the client's current date, the service SHALL return that many consecutive weeks, starting with that Monday, in order. Each week SHALL equal the week view of its Monday for the same current date. A non-Monday date or a count outside 1 to 12 SHALL be rejected.

#### Scenario: Four weeks
- **WHEN** a client requests 4 weeks from 2026-12-14 with current date 2026-12-23
- **THEN** the response holds the weeks of 2026-12-14, 2026-12-21, 2026-12-28 and 2027-01-04, in that order

#### Scenario: Same as single weeks
- **WHEN** a client requests 3 weeks from 2026-12-21 with current date 2026-12-23, and the rest of this week and next week have planned workouts
- **THEN** each week, its projected form included, equals the week view of its Monday

#### Scenario: Invalid range
- **WHEN** a client requests weeks from 2026-12-22, or 13 weeks, or 0 weeks
- **THEN** the service answers with a validation error

### Requirement: Week header data
Each week in the week view and the week range SHALL also carry its ISO week number, its week plan (focus and target time, or none), its done distance and, per sport family with any done or planned time, its done time, done distance, done load and planned time. Done values SHALL count all activities of the week, as the done totals do.

#### Scenario: Week number at the year boundary
- **WHEN** a client requests the week of 2026-12-28
- **THEN** its number is 53, and the week of 2027-01-04 has number 1

#### Scenario: Sport split
- **WHEN** a week has a ride of 4860 s / 21 km / load 32, a run of 1860 s / 3.6 km / load 31 and a planned strength workout of 2700 s
- **THEN** ride has 4860 s, 21 km, 32 and no planned time; run has 1860 s, 3.6 km, 31; gym has no done time and 2700 s planned; and the week's done distance is 24.6 km

#### Scenario: Week plan included
- **WHEN** the week of 2027-06-21 has the focus "taper and race"
- **THEN** that week carries the focus, and a week without a plan carries none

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

### Requirement: Workout chosen for an activity
The service SHALL let a client set for an activity the planned workout of its local day that it fulfils, whatever its sport, or that it fulfils none, or return it to automatic matching. A choice SHALL win over automatic matching in every view and survive syncs. A workout SHALL be chosen by at most one activity: a later choice replaces the earlier. A choice whose workout is deleted or moved to another day SHALL count as automatic. A workout that is unknown or of another day SHALL be rejected.

#### Scenario: Choose a workout
- **WHEN** a day has two planned runs and the client chooses the second for the activity matched to the first
- **THEN** the week view shows the activity as fulfilling the second, and its detail names that workout

#### Scenario: Another sport
- **WHEN** a client chooses a planned `run` for an `other` activity of that day
- **THEN** the run workout is fulfilled by it

#### Scenario: No workout
- **WHEN** a client sets that an activity fulfils none
- **THEN** it is unplanned, and the workout can be fulfilled by another activity of the day

#### Scenario: Back to automatic
- **WHEN** a client returns that activity to automatic matching
- **THEN** it fulfils the workout again as before

#### Scenario: Chosen twice
- **WHEN** a second activity of the day is set to a workout already chosen for a first one
- **THEN** only the second one is set to it

#### Scenario: Chosen workout deleted
- **WHEN** the chosen workout is deleted
- **THEN** the activity is matched automatically

#### Scenario: Workout of another day rejected
- **WHEN** a client chooses a workout of the day before the activity
- **THEN** the service answers with a validation error and nothing changes

### Requirement: Heart-rate targets in the profile
The intensity of an estimate's segment with a target in beats per minute SHALL be placed by the athlete's heart-rate zones as in activity-segments / Segment intensity, and be bpm / LTHR without them. The load of the estimate SHALL NOT depend on this.

#### Scenario: Easy run in bpm
- **WHEN** a step targets 140-150 bpm, heart-rate zone 1 ends at 157 bpm and the LTHR is 187
- **THEN** its segment is drawn in zone 1 and the estimated load is the same as without heart-rate zones

### Requirement: Note of a past workout
The service SHALL let a client change the note alone, at most 4000 characters, of a workout of any date. A note changed on a past workout SHALL NOT mark it as changed since the last push.

#### Scenario: Reason for skipping
- **WHEN** a client sets the note "Ill" on a workout dated before the current date
- **THEN** the note is stored and every other value is unchanged

#### Scenario: Stays in the app
- **WHEN** the note of a pushed workout is changed after its date
- **THEN** its week has nothing to push
