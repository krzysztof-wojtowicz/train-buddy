# Spec Delta

## ADDED Requirements

### Requirement: Workout dialog on a phone
On a phone the workout dialog SHALL keep one size while steps are added, opened, changed or moved. An open step SHALL show type, length and target on rows of their own, paired values side by side, and the buttons to move and remove a step SHALL be at least 44 px high. A step that is opened or moved SHALL stay in view.

#### Scenario: Edit a step in a repeat
- **WHEN** the user opens an interval inside a repeat on a 402 px viewport and picks a heart-rate range
- **THEN** type, length and both range fields are fully visible without horizontal scrolling

#### Scenario: Move a step into a repeat
- **WHEN** the user moves a step down into a repeat
- **THEN** the dialog keeps its width and height and the moved step is visible

#### Scenario: Long sport name
- **WHEN** the chosen sport is the one with the longest name
- **THEN** date and sport still share one row in equal halves, the name shortened with an ellipsis
