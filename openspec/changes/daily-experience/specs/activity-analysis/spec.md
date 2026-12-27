# Spec Delta

## ADDED Requirements

### Requirement: Charts draw themselves
When an activity is shown, the lines of the combined and per-metric charts SHALL be revealed from left to right in under 1.2 s, once, together with the track. Toggling a metric or the axis SHALL NOT repeat it. Under reduced motion they SHALL be complete at once.

#### Scenario: Open an activity
- **WHEN** an activity with a recording is shown
- **THEN** its charts appear from left to right

#### Scenario: Toggle a metric
- **WHEN** the user turns on Power
- **THEN** the chart shows it without being drawn again

#### Scenario: Reduced motion
- **WHEN** the user prefers reduced motion
- **THEN** the charts are complete at once

### Requirement: Zones beside wider laps
From 768 px the zones SHALL take about one third and the laps card about two thirds of the row. Below that they SHALL be stacked, each as wide as the page content.

#### Scenario: Desktop
- **WHEN** an activity is shown 1280 px wide
- **THEN** the laps card is about twice as wide as the zone cards

#### Scenario: Plan view on a phone
- **WHEN** the Plan view of an activity with power is shown 360 px wide
- **THEN** zones and laps fit the screen and nothing scrolls horizontally

### Requirement: Plan steps on a phone
Up to 480 px wide the plan step table SHALL show length and target under the step chip and leave out the average power.

#### Scenario: Narrow step row
- **WHEN** a step of 5:00 at 250-265 W is shown 390 px wide
- **THEN** "5:00" and "250-265w" are under its chip and the row holds time, heart rate, speed and score
