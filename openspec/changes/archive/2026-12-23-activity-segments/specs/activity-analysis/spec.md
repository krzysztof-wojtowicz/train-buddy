# Spec Delta

## MODIFIED Requirements

### Requirement: Laps API
The detail API SHALL return the device segments (the laps of the original FIT file in order, with number, start offset, elapsed and moving time, distance, average speed, average and max heart rate, average power, cadence and elevation gain where recorded) and the detected segments, each with type, correction flag, intensity and zone, and the plan match score or none. Without a FIT file there SHALL be no device segments.

#### Scenario: Run with three laps
- **WHEN** a run's FIT file holds three laps
- **THEN** the response holds three device segments in order with distance, times, averages and type, and the detected segments

#### Scenario: No FIT file
- **WHEN** the original file is a GPX file or missing
- **THEN** the response holds no device segments and holds the detected segments

#### Scenario: Plan match in the detail
- **WHEN** the activity fulfils a workout with an approximate score of 87
- **THEN** the response holds score 87, approximate

## ADDED Requirements

### Requirement: Laps card on the detail screen
Every activity SHALL show a laps card under a "Laps" heading, set apart from the zones: the activity profile of the shown source, then a table of its segments with number, type chip, duration, distance, pace (run family) or speed, average heart rate, and average power when any segment has power. With both sources a Device / Detected toggle SHALL sit on the right of the heading, Device chosen on opening; with one source no toggle is shown.

#### Scenario: Laps shown
- **WHEN** a run with five laps is shown
- **THEN** a table lists five laps with type, duration, distance, pace and average heart rate, and Device is chosen

#### Scenario: Single lap still shown
- **WHEN** an activity has one lap
- **THEN** the laps card shows that lap, and the toggle when detected segments exist

#### Scenario: No laps shows detected
- **WHEN** an activity without laps has 3 detected segments
- **THEN** the laps card shows those 3 segments and no toggle

#### Scenario: Switch to detected
- **WHEN** the user picks Detected on a run with five laps and 7 detected segments
- **THEN** the table and the profile show the 7 detected segments

#### Scenario: Lap row highlight
- **WHEN** the user hovers a lap
- **THEN** its whole row is highlighted

#### Scenario: Zones and laps apart
- **WHEN** a run with heart-rate zones and five laps is shown
- **THEN** the zone bars (each percentage right after its bar) are under "Heart rate zones" and the laps table, in its own bordered card, under a separate "Laps" heading


### Requirement: Segment type chips
Each segment row SHALL show its type as a chip in the type's step color: Warm up, Interval, Steady, Rest, Cool down or Other, with the zone ("Z4") after it when known. Pressing the chip SHALL open a picker of the six types and "Auto"; picking a type sets the correction, "Auto" clears it. A corrected chip SHALL be marked as corrected.

#### Scenario: Chips of an interval run
- **WHEN** the laps card shows a warm-up lap and an interval lap at zone 5
- **THEN** the rows show "Warm up" and "Interval Z5" chips in their step colors

#### Scenario: Correct a type
- **WHEN** the user presses the chip of lap 3 and picks Interval
- **THEN** lap 3 shows a corrected "Interval" chip and the profile redraws it as an interval

#### Scenario: Back to auto
- **WHEN** the user picks Auto on a corrected chip
- **THEN** the chip shows the computed type, not marked as corrected

### Requirement: Plan match on the detail screen
An activity with a plan match score SHALL show "Plan match n%" ("~n%" when approximate) in the laps card heading, with the planned workout's name in its title.

#### Scenario: Match shown
- **WHEN** a ride fulfils "4x8 threshold" with a paired score of 92
- **THEN** the laps card heading shows "Plan match 92%"

#### Scenario: No match
- **WHEN** an activity fulfils no workout
- **THEN** no plan match is shown

### Requirement: Lap boundaries on the combined chart
The combined stream chart SHALL draw a thin vertical line at the start of each segment of the source chosen in the laps card except the first, on the time and on the distance axis alike. Hovering a row of the laps card SHALL also shade that segment's span on the chart, on either axis, until the pointer leaves the row.

#### Scenario: Lines at laps
- **WHEN** a run with five laps is shown with Device chosen
- **THEN** the combined chart shows four vertical lines at the lap starts

#### Scenario: Lines follow the toggle
- **WHEN** the user picks Detected with 7 detected segments
- **THEN** the chart shows six lines at the detected segment starts

#### Scenario: One segment, no line
- **WHEN** an easy run has one detected segment and no laps
- **THEN** the chart shows no lap lines

#### Scenario: Hovered lap shaded on the chart
- **WHEN** the user hovers the third lap of a run with five laps
- **THEN** the combined chart shades the span from the third lap's start to the fourth lap's start, and the shade goes away when the pointer leaves the row

## REMOVED Requirements

### Requirement: Laps table on the detail screen
**Reason**: The laps table showed only device laps and only with more than one lap; every activity now has segments.
**Migration**: Replaced by "Laps card on the detail screen", which is always shown and adds the source toggle, type chips and profile.
