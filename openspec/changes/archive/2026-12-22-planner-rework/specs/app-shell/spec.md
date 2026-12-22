# Spec Delta

## ADDED Requirements

### Requirement: Shared cards
Every card on the Dashboard and the Planner (form tiles, Recovery, Last activity, week card, calendar, chart card, day tiles) and every activity tile SHALL use one shared card surface: surface background, border, large radius and padding from the design tokens. A clickable card SHALL show one shared hover state.

#### Scenario: Same card on every screen
- **WHEN** the Dashboard week card, a Planner day tile and an Activities tile are rendered
- **THEN** they share background, border and radius

#### Scenario: Clickable card hover
- **WHEN** the pointer is over an activity tile on the Planner or the Activities screen
- **THEN** both show the same hover state

### Requirement: Shared dialog
Every modal dialog SHALL use one shared style with a title, a body and an action footer with the primary action rightmost. It SHALL take focus when opened, keep focus inside while open, close on Escape or a Close/Cancel button, and return focus to the control that opened it.

#### Scenario: Open and close by keyboard
- **WHEN** the user opens the workout dialog and presses Escape
- **THEN** the dialog closes, nothing is saved and focus returns to the control that opened it

#### Scenario: Dialog layout
- **WHEN** the workout dialog is shown
- **THEN** it has the title "Add workout" or "Edit workout" and Save as the rightmost footer action
