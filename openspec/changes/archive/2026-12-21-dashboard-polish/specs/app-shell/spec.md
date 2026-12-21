# Spec Delta

## ADDED Requirements

### Requirement: Smooth chart cursor
On every line chart the vertical cursor line and its dots SHALL glide to a new position with a short transition instead of jumping. When the user prefers reduced motion, they SHALL move without transition.

#### Scenario: Dots glide
- **WHEN** the user moves the cursor from one day to the next on any line chart
- **THEN** the vertical line and the dots move to the new day with a short smooth transition

### Requirement: Stable chart legend
Every chart SHALL have a compact legend naming each series with its color and its value at the cursor, on one line where the chart is wide enough. Each legend entry SHALL keep a fixed position and width while values change or disappear.

#### Scenario: Legend stays put
- **WHEN** the user moves the cursor across a chart and the legend values change length, for example from 9.8 to 10.2
- **THEN** no legend entry changes its position

## MODIFIED Requirements

### Requirement: Shared single-choice toggle
Single-choice option groups (dashboard chart range, activity feel and RPE) SHALL use one shared segmented toggle. The selected option SHALL be visually marked and exposed to assistive technology as pressed. When the selection changes, the marker SHALL slide to the new option in under 250 ms, stretching toward it while it moves. When the user prefers reduced motion, the marker SHALL move without animation.

#### Scenario: Pick a chart range
- **WHEN** the user selects "1y" in the dashboard range toggle
- **THEN** "1y" is marked as selected and pressed, and the other options are not

#### Scenario: Marker slides
- **WHEN** the user selects another option in any segmented toggle
- **THEN** the selection marker moves from the old option to the new one with a short sliding animation

#### Scenario: Cleared selection
- **WHEN** the user clears a clearable toggle such as activity feel
- **THEN** no option is marked and no marker is shown

### Requirement: Chart style
All line charts SHALL be drawn without a background grid and without point markers, with smoothed lines. Hovering a chart SHALL show a vertical line at the cursor position and a dot on each line series at that position, filled with that series' line color; there SHALL be no horizontal cursor line. A value with no neighbouring value on either side SHALL still be visible as a single dot.

#### Scenario: Idle chart
- **WHEN** the dashboard fitness chart is rendered and not hovered
- **THEN** it shows smoothed lines with no grid lines and no point markers

#### Scenario: Hover
- **WHEN** the user hovers a day on any line chart
- **THEN** a vertical line and one dot per line series appear at that day, each dot filled with its line's color, and no horizontal line is shown

#### Scenario: Isolated value
- **WHEN** a wellness measure has a value on one day with no value on the days before and after it
- **THEN** that value is shown as a dot
