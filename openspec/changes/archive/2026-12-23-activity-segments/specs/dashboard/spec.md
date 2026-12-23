# Spec Delta

## MODIFIED Requirements

### Requirement: Week totals by sport
The Dashboard SHALL show one Monday-Sunday week in a card, by default the last complete week, named "Last week", "This week" or its date range, with total time, distance and load, and those per sport group trained. The totals and each group row SHALL be set like the Planner's active week header: time, distance and load as groups with dividers, the load muted after its divider, in aligned columns. A missing distance SHALL show a dash.

#### Scenario: Last week by default
- **WHEN** the user opens the Dashboard on Wednesday 23 December 2026
- **THEN** the card shows "Last week" with the totals of 14 to 20 December

#### Scenario: Week without training
- **WHEN** the shown week has no activities
- **THEN** it shows zero time and load and "No training"

#### Scenario: Distance by sport
- **WHEN** the week has runs of 10 and 12 km, a trail run of 5 km and a ride of 45 km
- **THEN** All run shows 27 km, All ride 45 km and the total 72 km

#### Scenario: Sport without distance
- **WHEN** the week has a strength session without distance
- **THEN** the Other row shows a dash for distance

#### Scenario: Set like the Planner header
- **WHEN** the week has 5 h 10 min, 98 km and load 320
- **THEN** the totals read 5 h 10 min, 98 km and 320 separated by dividers, 320 muted, aligned with the group rows' columns

### Requirement: Last activity card
The Dashboard SHALL show a card with the newest activity: name, sport family marker, local date, moving time, distance (omitted if missing) and load, linking as a whole to the activity, with a small activity profile on the right, left of the track thumbnail (line only, family color, no map) when it has GPS.

#### Scenario: Newest activity shown
- **WHEN** the newest activity is "Morning Run" on 20 December 2026 with 52 min, 10.2 km and load 64
- **THEN** the card shows "Morning Run", a run-colored marker, the date, 52 min, 10.2 km and 64

#### Scenario: Card opens the activity
- **WHEN** the user clicks the card
- **THEN** the activity's page opens

#### Scenario: Activity without distance
- **WHEN** the newest activity has no distance
- **THEN** the card shows moving time and load and no distance

#### Scenario: Track thumbnail
- **WHEN** the newest activity has a GPS track
- **THEN** the card shows its profile and, right of it, its line without a map background

#### Scenario: No track
- **WHEN** the newest activity has no GPS track
- **THEN** the card shows its profile on the right and no thumbnail

### Requirement: Calendar day links
A day with entries SHALL link to the Planner with its week as the active week; an empty day SHALL not be a link.

#### Scenario: Single activity day
- **WHEN** the user clicks 20 December with one activity and no plan
- **THEN** the Planner opens with the week of 14 December active

#### Scenario: Day with plans
- **WHEN** the user clicks 23 December, which has a planned workout
- **THEN** the Planner opens with the week of 21 December active

#### Scenario: Empty day
- **WHEN** a day has no entries
- **THEN** it is not a link

## ADDED Requirements

### Requirement: Calendar day dots
Each day SHALL show one dot per entry in its sport family color: filled per activity, outlined per `planned` workout, muted outlined per `skipped` workout. A fulfilled workout SHALL show only the activity's dot. No sport icon SHALL be shown. Each dot SHALL have an accessible name with the entry's name.

#### Scenario: Done and planned days
- **WHEN** 20 December has one run and 23 December one planned ride
- **THEN** 20 December shows a filled run-colored dot and 23 December an outlined ride-colored dot

#### Scenario: Fulfilled plan shows once
- **WHEN** a planned run on 18 December is fulfilled by a run
- **THEN** 18 December shows one filled run-colored dot

#### Scenario: Single entry shows only its dot
- **WHEN** 20 December has one gravel ride
- **THEN** 20 December shows the ride-colored dot and no sport icon

#### Scenario: Skipped workout
- **WHEN** a workout on 15 December is `skipped`
- **THEN** 15 December shows a muted outlined dot

## REMOVED Requirements

### Requirement: Calendar day entries
**Reason**: A single entry no longer shows its sport icon; days show dots only.
**Migration**: Replaced by "Calendar day dots", identical apart from the sport icon.
