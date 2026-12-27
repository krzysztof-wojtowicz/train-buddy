# Spec Delta

## ADDED Requirements

### Requirement: Header stays in place while loading
The title, the "Today" button and the range toggle SHALL be in their final place from the first paint and SHALL NOT move when data arrives.

#### Scenario: Dashboard loads
- **WHEN** the Dashboard is opened on a 402 px viewport and its data arrives
- **THEN** the "Today" button and the range toggle have the same position before and after

## MODIFIED Requirements

### Requirement: Chart hover drives the tiles
While a day of the fitness chart is hovered or picked with a finger, the tiles SHALL show that day's values, changes against 7 days earlier and form zone, and a line above the chart SHALL show its date and load. Values of a projected day SHALL be in italics and its load named planned. Without a hovered day the tiles SHALL show today. The tiles SHALL NOT change size or position while values change.

#### Scenario: Hover a past day
- **WHEN** the user hovers 16 December with CTL 45.2, ATL 50.4, TSB -5.2 and load 84
- **THEN** the tiles show 45, 50 and -5, and the line shows "Wed 16 Dec" and load 84

#### Scenario: Hover a projected day
- **WHEN** the user hovers a day after today
- **THEN** the tiles show its projected values in italics and the line shows its planned load

#### Scenario: Pointer leaves the chart
- **WHEN** the pointer leaves the chart
- **THEN** the tiles show today's values again

#### Scenario: No day a week earlier
- **WHEN** the user hovers the third day of the range
- **THEN** the tiles show its values without a change

#### Scenario: Finger on the chart
- **WHEN** the user drags a finger to 16 December, lifts it and then presses outside the chart
- **THEN** the tiles show that day until the press outside, and today's values after it
