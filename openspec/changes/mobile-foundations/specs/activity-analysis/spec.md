# Spec Delta

## ADDED Requirements

### Requirement: Lap rows on a touch screen
On a touch screen, pressing a row of the laps card SHALL highlight it and shade its segment on the combined chart until the same row or another one is pressed. Scrolling over rows SHALL NOT highlight them.

#### Scenario: Press a lap
- **WHEN** the user presses the third lap and then the fourth
- **THEN** the third segment is shaded, then only the fourth

#### Scenario: Press again
- **WHEN** the user presses the highlighted lap again
- **THEN** no segment is shaded

## MODIFIED Requirements

### Requirement: Charts synchronized with the map
Hovering or touching a point in any chart SHALL show the values at that point in every chart and mark the recorded position on the map.

#### Scenario: Hover synchronizes charts and map
- **WHEN** the user hovers a point in the combined chart of an activity with GPS
- **THEN** every per-metric chart shows its value there and the map marks the position

#### Scenario: Drag a finger along a chart
- **WHEN** the user drags a finger sideways on the combined chart
- **THEN** the other charts and the map position follow the finger
