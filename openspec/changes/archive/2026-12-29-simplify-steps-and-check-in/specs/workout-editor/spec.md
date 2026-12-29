# Spec Delta

## MODIFIED Requirements

### Requirement: Step rows
The step builder SHALL show each step as a collapsed block: a bar in its type's color on the left, the type in the primary text color, then its length and target muted. A repeat SHALL be a framed block with its count in a header band and its steps indented below. Move up, move down and remove (×) SHALL always be on the right, and field units inside the fields, muted. Only one block SHALL be expanded at a time.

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

#### Scenario: Expand one row
- **WHEN** a warm-up block is expanded and the user presses the interval block
- **THEN** the interval block is expanded and the warm-up block collapses

#### Scenario: Remove a step
- **WHEN** the user removes the rest step from an expanded block
- **THEN** it is gone from the list and the estimate updates

#### Scenario: Steady step type
- **WHEN** the user expands a block
- **THEN** the type toggle offers Warm up, Interval, Rest, Cool down and Other, and no "Steady"

### Requirement: Workout profile
Between the "Steps" heading and the step list the dialog SHALL show a profile bar: one segment per expanded step, its width proportional to duration. Warm-ups SHALL be blue, cool-downs green, rests and other steps grey. Intervals SHALL take the color and height of their intensity's zone, higher zones taller and warmer; other steps' heights follow their intensity. Segments without duration or intensity SHALL be drawn minimal. Activity profiles SHALL be drawn the same way.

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
- **WHEN** the workout is one continuous interval at power zone 2
- **THEN** its segment is drawn in the zone 2 color at the zone 2 height

#### Scenario: Easy run as one warm-up
- **WHEN** the workout has one warm-up at heart-rate zone 2
- **THEN** its segment is blue at the zone 2 height
