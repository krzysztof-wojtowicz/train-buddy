# Spec Delta

## ADDED Requirements

### Requirement: Laps under the chart
The laps card SHALL come directly after the combined chart and before the zones at every width, so that a lap and its span on the chart can be read together.

#### Scenario: Phone on its side
- **WHEN** an activity with laps and zones is shown on an 874 x 402 px viewport
- **THEN** chart, laps and zones follow each other in one column, each as wide as the page content

#### Scenario: Order on a desktop
- **WHEN** the activity is shown on a 1512 px viewport
- **THEN** the laps card is on the left and the zones are on the right, both below the chart

### Requirement: Lap rows fit their card
The laps card and the zone cards SHALL lay out by their own width, not the screen's: at any card width from 320 px no text SHALL overlap another, be cut, wrap inside a value or leave the card. When a row does not fit on one line, its pace or speed, heart rate and power SHALL move to a second, muted line under time and distance.

#### Scenario: Wide card
- **WHEN** laps with power are shown in a card 700 px wide
- **THEN** each lap is one line with all its values, aligned in columns

#### Scenario: Narrow card
- **WHEN** the same laps are shown in a card 370 px wide
- **THEN** each lap has number, type chip, time and distance on the first line and pace, heart rate and power on the second

#### Scenario: Narrow zone card
- **WHEN** heart-rate zones are shown in a card 260 px wide
- **THEN** bounds, bar, percentage and time do not overlap

## MODIFIED Requirements

### Requirement: Zones beside wider laps
When the page content is at least 960 px wide, the laps card SHALL take about two thirds of the row on the left and the zones about one third on the right. Below that they SHALL be stacked, each as wide as the page content.

#### Scenario: Desktop
- **WHEN** an activity is shown 1280 px wide
- **THEN** the laps card is about twice as wide as the zone cards

#### Scenario: Plan view on a phone
- **WHEN** the Plan view of an activity with power is shown 360 px wide
- **THEN** zones and laps fit the screen and nothing scrolls horizontally

### Requirement: Segment type chips
Each segment row SHALL show its type as a chip tinted in the type's step color, with its text on one line and no colored side bar, in the style of the zone cells on Stats: Warm up, Interval, Rest, Cool down or Other, with the zone ("Z4") after it when known. Pressing the chip SHALL open a picker of the five types and "Auto"; picking a type sets the correction, "Auto" clears it. A corrected chip SHALL be marked as corrected.

#### Scenario: Chips of an interval run
- **WHEN** the laps card shows a warm-up lap and an interval lap at zone 5
- **THEN** the rows show "Warm up" and "Interval Z5" chips in their step colors

#### Scenario: Correct a type
- **WHEN** the user presses the chip of lap 3 and picks Interval
- **THEN** lap 3 shows a corrected "Interval" chip and the profile redraws it as an interval

#### Scenario: Back to auto
- **WHEN** the user picks Auto on a corrected chip
- **THEN** the chip shows the computed type, not marked as corrected

### Requirement: Plan steps on a phone
In a card up to 480 px wide the plan step table SHALL show length and target under the step chip and leave out the average power.

#### Scenario: Narrow step row
- **WHEN** a step of 5:00 at 250-265 W is shown 390 px wide
- **THEN** "5:00" and "250-265w" are under its chip and the row holds time, heart rate, speed and score
