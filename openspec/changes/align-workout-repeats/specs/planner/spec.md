# Spec Delta

## MODIFIED Requirements

### Requirement: Add and edit workouts
The user SHALL be able to add a workout to any day and to edit or delete an existing one in a form with date, sport, name, description and optional duration and load. While the description is typed, the form SHALL show the estimated duration and load, mark an incomplete estimate, and warn about each ignored repeat header, saying a blank line before it makes intervals.icu repeat the block.

#### Scenario: Add a workout
- **WHEN** the user adds a workout on Thursday with sport Indoor ride, name "Threshold" and description "- 1h Z2", and saves
- **THEN** Thursday shows "Threshold" with 1 h 0 min and load 42 without a page reload

#### Scenario: Estimate while typing
- **WHEN** the user types "- 10m Z1" and "- 5km Z3" into the description
- **THEN** the form shows 10 min and load 4 and marks the estimate as incomplete

#### Scenario: Delete a workout
- **WHEN** the user deletes a workout from its form
- **THEN** it disappears from its day without a page reload

#### Scenario: Ignored repeat warned
- **WHEN** the user types "- 10m Z2" followed directly by "3x" and "- 4m 95%"
- **THEN** the form warns that "3x" is ignored and suggests a blank line before it
