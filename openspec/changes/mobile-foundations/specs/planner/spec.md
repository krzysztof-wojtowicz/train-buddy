# Spec Delta

## ADDED Requirements

### Requirement: Planner placeholder
While the weeks load, the Planner SHALL show the summary bar, one full week and compact weeks below it as placeholders with the columns, header position and approximate heights the weeks will have at the current width.

#### Scenario: Desktop placeholder
- **WHEN** the Planner loads on a 1512 px viewport
- **THEN** each placeholder week has its header on the left and seven day columns with the same edges as the loaded weeks

#### Scenario: Phone placeholder
- **WHEN** the Planner loads on a 402 px viewport
- **THEN** each placeholder week has its header above its stacked days, and the first loaded week appears in the same place

## MODIFIED Requirements

### Requirement: Week list
The Planner SHALL show a vertical list of Monday-Sunday weeks. From 1100 px each week SHALL be a row with its week header on the left and its seven days as equal columns across the remaining width, the same in every week. It SHALL open with the active week, by default the current one, at the top and later weeks after it. The active week SHALL be in the URL. Today SHALL be highlighted.

#### Scenario: Opens on the current week
- **WHEN** the user opens the Planner on Wednesday 2026-12-23
- **THEN** the first row is 2026-12-21 to 2026-12-27 and is active, later weeks follow, and 23 Dec is highlighted

#### Scenario: Deep link to a week
- **WHEN** the user reloads on the URL of the active week of 2027-01-04
- **THEN** the first row is the week of 2027-01-04 and it is active

#### Scenario: Same columns in every week
- **WHEN** the Planner is opened 1280 px wide with an active and a compact week
- **THEN** each day column of the compact week has the same left edge and width as that day in the active week

### Requirement: Loading weeks
Later weeks SHALL load without limit as the user scrolls near the end of the list. Above the first week a "Load earlier weeks" control SHALL add the 4 weeks before it, keeping the weeks already on screen in place.

#### Scenario: Scroll down
- **WHEN** the user scrolls to the last loaded week
- **THEN** the following weeks are added below it

#### Scenario: Load earlier weeks
- **WHEN** the first row is 2026-12-21 and the user presses "Load earlier weeks"
- **THEN** the weeks of 2026-11-23 to 2026-12-14 are added above, and the week of 2026-12-21 stays at the same height on screen

### Requirement: Switching animation
From 1100 px, switching the active week SHALL animate the old week collapsing and the new one expanding together, in about 200 ms; below that the sizes SHALL change at once. The pressed header SHALL stay where it was on screen. When the expanded week does not fit below its header, the page SHALL scroll smoothly, once, to bring as much of it into view as fits, its header at least 16 px below the top edge. With reduced motion requested the switch SHALL be immediate.

#### Scenario: Header stays in place
- **WHEN** the current week is active and the user presses the header of the week two rows below it
- **THEN** that header stays at the same height on screen while the current week collapses above it

#### Scenario: Reduced motion
- **WHEN** the browser requests reduced motion and the user switches the active week
- **THEN** the weeks change size without animation

#### Scenario: One movement on a phone
- **WHEN** the user switches from an active week to the one below it on a 402 x 874 px viewport
- **THEN** the pressed header does not jump, and at most one scroll in one direction follows

#### Scenario: Header fully visible
- **WHEN** the page has scrolled to a newly active week taller than the screen
- **THEN** its header is fully visible, at least 16 px below the top edge
