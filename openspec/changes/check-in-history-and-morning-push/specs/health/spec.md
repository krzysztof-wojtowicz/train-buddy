# Spec Delta

## ADDED Requirements

### Requirement: Check-in card
Health SHALL show a Check-in card that charts energy, soreness, stress and mood over the page's range in one chart, each as a line of its own color on a scale from 1 to 5, with a legend. Days without an answer SHALL leave a gap. Over 31 days the lines SHALL be 7-day averages, and the card SHALL say so. The card SHALL load, fail and change its range like the metric cards.

#### Scenario: Four lines
- **WHEN** Health shows 7 days with check-ins
- **THEN** one chart shows four lines in different colors

#### Scenario: Equal answers
- **WHEN** energy and mood are both 4 on every day
- **THEN** both lines can be seen, and picking a day shows 4 for both

#### Scenario: Long range
- **WHEN** the user picks 1 year
- **THEN** the lines are 7-day averages and labelled as such

#### Scenario: Missing day
- **WHEN** one day of the week has no check-in
- **THEN** the lines have a gap there

#### Scenario: No check-ins
- **WHEN** the range has no check-in
- **THEN** the card says "No check-ins in this range"

### Requirement: Check-in notes
Below the chart the card SHALL list the notes of the range with their dates, newest first: at most five until the user asks for all. Days without a note SHALL NOT be listed, and without any note there SHALL be no list.

#### Scenario: Notes listed
- **WHEN** two of seven check-ins have a note
- **THEN** those two are listed with their dates, the newer one first

#### Scenario: Many notes
- **WHEN** the range has 12 notes
- **THEN** five are shown, and "Show all" shows the rest

## MODIFIED Requirements

### Requirement: Health layout
The cards SHALL be stacked in one column below 1024 px. From 1024 px they SHALL sit in two columns: HRV and Resting HR side by side, Sleep across the full width, Check-in across the full width, then Steps and Floors side by side.

#### Scenario: Phone layout
- **WHEN** Health is opened on a 390 px viewport
- **THEN** the six cards are stacked in one column, without horizontal scrolling

#### Scenario: Desktop layout
- **WHEN** Health is opened on a 1280 px viewport
- **THEN** HRV and Resting HR share the first row, Sleep fills the second, Check-in the third, and Steps and Floors share the fourth
