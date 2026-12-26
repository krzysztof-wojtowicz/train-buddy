# Spec Delta

## ADDED Requirements

### Requirement: Planner refresh on return
When the user returns to the Planner's window, the loaded weeks, events and season summary SHALL update in place to the stored state, keeping the active week and the scroll position and showing no placeholders. The refresh SHALL wait while a dialog is open or a workout is being dragged.

#### Scenario: Week planned by Claude
- **WHEN** Claude saves workouts for next week and the user returns to the open Planner
- **THEN** the workouts appear, and the active week and scroll position stay

#### Scenario: Dialog open
- **WHEN** the user returns to the window with the workout dialog open
- **THEN** the typed values stay, and the weeks update once the dialog is closed

#### Scenario: Refresh fails
- **WHEN** the refresh request fails
- **THEN** the weeks shown before stay and an error message appears
