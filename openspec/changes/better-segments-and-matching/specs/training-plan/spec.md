# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
