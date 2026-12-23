# workout-library Specification

## Purpose
Reusable workout templates: the athlete saves a planned workout's content once and fills new workouts from it in the workout dialog.

## Requirements

### Requirement: Template records
The service SHALL store workout templates with a catalog sport, a name of 1-200 characters, a note and steps, validated as planned workouts are. Templates have no date and are never pushed or changed by sync. Several templates MAY share a name.

#### Scenario: Save a template
- **WHEN** a client saves a run template "Intervals 10x1km" with a warm-up, a 10x repeat and a cool-down
- **THEN** the response holds a new ID and those values

#### Scenario: Invalid template rejected
- **WHEN** a client saves a template with an unknown sport, an empty name or a nested repeat
- **THEN** the service answers with a validation error that names the invalid field, and nothing is stored

### Requirement: Template list and delete
The service SHALL list all templates ordered by sport family and name, and delete a template by ID; unknown IDs SHALL get 404. Deleting a template SHALL NOT change any planned workout.

#### Scenario: List templates
- **WHEN** templates "Long run" (run), "Easy run" (run) and "Sweet spot" (indoor ride) exist
- **THEN** the list holds "Sweet spot" under ride and "Easy run", "Long run" under run, each with its sport

#### Scenario: Delete a template used before
- **WHEN** a workout was filled from template "Easy run" and the template is deleted
- **THEN** the template is no longer listed and the workout is unchanged

#### Scenario: Unknown template
- **WHEN** a client deletes an unknown template ID
- **THEN** the service answers 404 with a JSON error

### Requirement: Save as template in the dialog
The editable workout dialog SHALL offer "Save as template", which stores the dialog's sport, name, note and steps as a new template and confirms it, without saving or closing the workout. A failed save SHALL show the reason in words, such as a missing name.

#### Scenario: Save the current workout as a template
- **WHEN** the user builds "Intervals 10x1km" in the dialog and presses "Save as template"
- **THEN** a success message is shown, the template is listed under "From template", and the dialog stays open unsaved

#### Scenario: Save without a name
- **WHEN** the user presses "Save as template" with an empty name
- **THEN** the dialog says that the name is required and nothing is stored

### Requirement: Fill from a template
The workout dialog for a new workout SHALL offer "From template", a list of templates grouped by sport family with sport icons in their sport color. Picking one SHALL replace sport, name, note and steps in the dialog, keeping the date. Each entry SHALL offer a red delete control that turns into a red "Confirm" on the first press and deletes on the second.

#### Scenario: Fill the dialog
- **WHEN** the user adds a workout on Friday and picks template "Intervals 10x1km"
- **THEN** the dialog shows its sport, name, note and steps with Friday as date, and nothing is saved until Save

#### Scenario: Template edits stay local
- **WHEN** the user picks a template, changes a step and saves the workout
- **THEN** the workout has the changed step and the template is unchanged

#### Scenario: Delete from the list
- **WHEN** the user presses delete on a template entry and confirms
- **THEN** it disappears from the list

#### Scenario: No templates
- **WHEN** no templates exist
- **THEN** "From template" is disabled
