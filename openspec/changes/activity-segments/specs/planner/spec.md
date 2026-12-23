# Spec Delta

## MODIFIED Requirements

### Requirement: Activity tiles in the week
Activity cards (Planner, Activities list, Dashboard last activity) SHALL share one layout: sport icon and name, then time, distance and load (muted after a divider), then RPE as "n/10" and the feel face on one fixed line, each value only when present, and a small profile of the activity (activity-segments / Activity profile). A week tile SHALL link to the activity's detail.

#### Scenario: Tile of a run
- **WHEN** a day of the active week has a run of 3720 s, 12.1 km, load 64, RPE 7 and feel 4
- **THEN** its tile shows 62 min, 12.1 km, 64, 7/10 and the feel 4 face, and opens the run's detail

#### Scenario: Tile without feedback
- **WHEN** an indoor ride has no distance, RPE or feel
- **THEN** its tile shows moving time and load only

#### Scenario: Week tile profile
- **WHEN** a day of the active week has a ride with 10 device segments
- **THEN** its tile shows a small profile of 10 segments drawn like a planned workout's profile

### Requirement: Step rows
The step builder SHALL list each step as a collapsed block with a colored bar on its left for its type (warm-up, interval, steady, rest, cool-down, other), summarizing type, length and target, with the type in the primary text color and the length and target muted; repeats are a framed block showing their count with a header band, their steps indented below. Move up, move down and remove (×) SHALL always show on the right; field units show inside, muted. Only one block SHALL be expanded at a time.

#### Scenario: Row controls stay on the right
- **WHEN** the dialog shows a collapsed block and the user expands it
- **THEN** the block's row has move up, move down and remove, and the expanded editor has none

#### Scenario: Absolute fields on one row
- **WHEN** the user picks an absolute heart-rate target
- **THEN** the two fields are on one row without text labels, each with "bpm" inside the field

#### Scenario: Collapsed summary
- **WHEN** the dialog shows a 1 km interval at 3:30/km inside a 10x repeat
- **THEN** the block reads "Interval", "1 km", "3:30 /km" with the interval bar, inside a block labelled 10x

#### Scenario: Type and detail
- **WHEN** the dialog shows a 3 min interval
- **THEN** its block shows "Interval" in the primary text color and "3 min" muted

#### Scenario: Other step type
- **WHEN** the user expands a block and picks the type "Other"
- **THEN** the step has the type other and its block shows "Other" with a grey bar

#### Scenario: Steady step type
- **WHEN** the user expands a block and picks the type "Steady"
- **THEN** the step has the type steady and its block shows "Steady" with the steady bar

#### Scenario: Expand one row
- **WHEN** a warm-up block is expanded and the user presses the interval block
- **THEN** the interval block is expanded and the warm-up block collapses

#### Scenario: Remove a step
- **WHEN** the user removes the rest step from an expanded block
- **THEN** it is gone from the list and the estimate updates

### Requirement: Workout profile
Between the "Steps" heading and the step list the dialog SHALL show a profile bar: one segment per expanded step, its width proportional to duration. Warm-ups SHALL be blue, cool-downs green and rests and other steps grey. An interval's or steady step's color and height SHALL follow the zone of its intensity, higher zones taller and warmer; other steps' heights SHALL follow their intensity. Segments without duration or intensity SHALL be drawn at a minimal size. Activity profiles SHALL be drawn the same way.

#### Scenario: Profile of intervals
- **WHEN** the workout is a warm-up, 10x interval and rest, and a cool-down
- **THEN** the profile shows 22 segments with the intervals tallest, the warm-up blue, the rests grey and the cool-down green

#### Scenario: Profile of an other step
- **WHEN** the workout has one other step
- **THEN** its segment is drawn in the grey step color

#### Scenario: Interval color by zone
- **WHEN** one interval is at power zone 2 and another at power zone 5
- **THEN** the zone 5 interval is taller and drawn in the zone 5 color

#### Scenario: Steady color by zone
- **WHEN** the workout has one steady step at power zone 2
- **THEN** its segment is drawn in the zone 2 color at the zone 2 height

## ADDED Requirements

### Requirement: Plan match on the week tile
A week tile of an activity fulfilling a workout SHALL show its plan match score as "n%" right after the tick, prefixed with "~" when approximate, and nothing when it has no score.

#### Scenario: Paired score
- **WHEN** a ride fulfils "4x8 threshold" with a paired score of 92
- **THEN** its tile shows the tick, "92%" and "4x8 threshold"

#### Scenario: Approximate score
- **WHEN** a run fulfils a workout with an approximate score of 87
- **THEN** its tile shows "~87%" after the tick

#### Scenario: No score
- **WHEN** a padel session fulfils a workout without steps
- **THEN** its tile shows the tick and the workout name without a percentage
