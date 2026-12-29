# Spec Delta

## ADDED Requirements

### Requirement: Check-in on a day
Every day with a check-in, in the active and in compact weeks, SHALL show four small circles with the answers as digits, in the order energy, soreness, stress, mood. The color SHALL show how good the answer is, from red to purple: 5 is best for energy and mood, 1 for soreness and stress. A question without an answer SHALL be an empty outline. A day without a check-in SHALL show no circles. Pressing the circles SHALL show the names, the answers and the note.

#### Scenario: Answers as circles
- **WHEN** a day has energy 4, soreness 2, stress 1 and mood 5
- **THEN** it shows the circles 4, 2, 1, 5

#### Scenario: Color means good or bad
- **WHEN** a day has energy 5 and soreness 5
- **THEN** the energy circle has the best color and the soreness circle the worst

#### Scenario: Unanswered question
- **WHEN** a day has only energy 3 and mood 4
- **THEN** the second and third circles are empty outlines

#### Scenario: No check-in
- **WHEN** a day has no check-in
- **THEN** it shows no circles and is as high as before

#### Scenario: Details
- **WHEN** the user presses the circles of a day with the note "Slept badly"
- **THEN** the four names with their answers and the note are shown, and the week does not become active

#### Scenario: Compact week on a desktop
- **WHEN** a compact day with three activities and a check-in is shown on a 1512 px viewport
- **THEN** the day keeps its fixed height and nothing overlaps

## MODIFIED Requirements

### Requirement: Week list on a phone
Below 1100 px each week SHALL be its header above its days, with the days stacked in a column. In the active week each day SHALL show its header and full tiles. In a compact week each day SHALL take one line: its weekday and date, its compact tiles side by side, then its check-in circles, which move below the tiles only when they do not fit beside them. The Planner SHALL be usable from 360 px without horizontal scrolling, every workout dated today or later movable through its dialog.

#### Scenario: Phone viewport
- **WHEN** the Planner is opened 390 px wide
- **THEN** each week shows its header above its seven stacked days, the active week with full tiles and the others one line per day, and nothing scrolls horizontally

#### Scenario: Desktop columns
- **WHEN** the Planner is opened at least 1100 px wide
- **THEN** each week's seven days are side by side right of its header

#### Scenario: Empty days take little room
- **WHEN** a compact week with one workout is shown on an 874 x 402 px viewport
- **THEN** each day without tiles is one text line high, and the day with the workout only as high as its tile

#### Scenario: Circles on a narrow phone
- **WHEN** a compact day with two tiles and a check-in is shown 360 px wide
- **THEN** all four circles are fully visible and nothing scrolls horizontally
