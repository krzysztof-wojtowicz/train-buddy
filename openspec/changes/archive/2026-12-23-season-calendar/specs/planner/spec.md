# Spec Delta

## MODIFIED Requirements

### Requirement: Planner on a phone
Below 1100 px the Planner SHALL show the days stacked as an agenda, with the week header (week picker, summary, Push) staying visible at the top while the week view is scrolled, and scrolling away with it below the week view. It SHALL be usable from 360 px without horizontal scrolling, every workout dated today or later movable through its dialog.

#### Scenario: Phone viewport
- **WHEN** the Planner is opened 390 px wide
- **THEN** all seven days are stacked, the header stays at the top while scrolling, and nothing scrolls horizontally

#### Scenario: Desktop columns
- **WHEN** the Planner is opened at least 1100 px wide
- **THEN** the seven days are side by side across the full content width

#### Scenario: Header leaves with the week
- **WHEN** the user scrolls on a 390 px viewport past Sunday into the season section
- **THEN** the week header no longer covers the season section

## ADDED Requirements

### Requirement: Planner sections
The Planner SHALL show, from top to bottom, the week view and then the season section with the year calendar and the season summary. From 1100 px the summary SHALL be a column right of the calendar, staying in view while the calendar scrolls. Below that it SHALL be shown above the calendar.

#### Scenario: Desktop sections
- **WHEN** the Planner is opened 1280 px wide
- **THEN** the week view spans the full width, and below it the calendar and the summary sit side by side

#### Scenario: Phone sections
- **WHEN** the Planner is opened 390 px wide
- **THEN** the order is week view, summary, calendar

### Requirement: Events in the week view
Each day header in the week view SHALL show a small chip per event covering that day, in the event color, with "A", "B" or "C" before a race's name. Pressing a chip SHALL open the event dialog.

#### Scenario: Race chip
- **WHEN** an A race "Mazury Cup" covers Saturday and Sunday of the shown week
- **THEN** both day headers show a chip "A · Mazury Cup" in the race A color

#### Scenario: Open an event from a chip
- **WHEN** the user presses a trip chip
- **THEN** the event dialog opens with that trip for editing
