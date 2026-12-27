# Spec Delta

## MODIFIED Requirements

### Requirement: Segment type chips
Each segment row SHALL show its type as a chip in the type's step color: Warm up, Interval, Rest, Cool down or Other, with the zone ("Z4") after it when known. Pressing the chip SHALL open a picker of the five types and "Auto"; picking a type sets the correction, "Auto" clears it. A corrected chip SHALL be marked as corrected.

#### Scenario: Chips of an interval run
- **WHEN** the laps card shows a warm-up lap and an interval lap at zone 5
- **THEN** the rows show "Warm up" and "Interval Z5" chips in their step colors

#### Scenario: Correct a type
- **WHEN** the user presses the chip of lap 3 and picks Interval
- **THEN** lap 3 shows a corrected "Interval" chip and the profile redraws it as an interval

#### Scenario: Back to auto
- **WHEN** the user picks Auto on a corrected chip
- **THEN** the chip shows the computed type, not marked as corrected
