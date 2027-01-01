# Spec Delta

## MODIFIED Requirements

### Requirement: VO2 max history card
Health SHALL show a "VO2 max history" card below the Performance card with one chart of the running and cycling VO2 max, each a line in its sport's color. A sport without a reading in the chosen range SHALL have no line and no legend entry. At every position of the cursor the legend SHALL show a value for each line: the last reading up to that day, before the first one the first. Without any stored reading the card SHALL NOT be shown.

#### Scenario: Two sports
- **WHEN** there are running and cycling readings
- **THEN** one chart shows a line for each in its sport's color, with a legend

#### Scenario: Only running
- **WHEN** there are no cycling readings
- **THEN** the chart and its legend show running only

#### Scenario: Pick a reading
- **WHEN** the user hovers a day with a running reading of 57.4 and no cycling reading
- **THEN** the legend shows the date, 57.4 for running and the last cycling reading before it

#### Scenario: No history
- **WHEN** no VO2 max is stored
- **THEN** the card is not shown

#### Scenario: History cannot be loaded
- **WHEN** the request fails
- **THEN** an error message is shown in place of the card and the rest of Health stays usable

### Requirement: Check-in card
Health SHALL show a Check-in card that charts energy, soreness, stress and mood over the page's range in one chart, each as a line of its own color on a scale from 1 to 5, with a legend. Days without an answer SHALL leave a gap. Over 31 days the lines SHALL be 7-day averages, and the card SHALL say so. Below the chart it SHALL say on how many of the answered days alcohol was drunk, and on how many a lot. The card SHALL load, fail and change its range like the metric cards.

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

#### Scenario: Alcohol
- **WHEN** four check-ins of the range answer none, some, a lot and some
- **THEN** the card says "Alcohol on 3 of 4 days, a lot on 1"

#### Scenario: No check-ins
- **WHEN** the range has no check-in
- **THEN** the card says "No check-ins in this range"

## ADDED Requirements

### Requirement: Check-in note of a day
Below the check-in chart the card SHALL show the note of the day under the cursor, and nothing without a cursor or a note. The line SHALL keep its place, so that the page does not move.

#### Scenario: Day with a note
- **WHEN** the user points at a day with the note "Heavy legs"
- **THEN** the card shows "Heavy legs" and no other note

#### Scenario: Day without a note
- **WHEN** the user moves on to a day without a note, or away from the chart
- **THEN** no note is shown

## REMOVED Requirements

### Requirement: Check-in notes
**Reason**: The list grew below the chart without a link to what was being looked at.
**Migration**: The note of a day is shown while the cursor is on it (Check-in note of a day).
