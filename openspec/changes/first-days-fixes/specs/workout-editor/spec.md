# Spec Delta

## MODIFIED Requirements

### Requirement: Past workouts read-only
A planned workout dated before today SHALL open its dialog read-only: values and steps shown (Preview of a past workout) without edit fields, and Delete offered. Only its note SHALL be editable, with "Save note". It SHALL NOT be draggable.

#### Scenario: Open a skipped workout
- **WHEN** the user opens a skipped workout with steps from Monday, today being Wednesday
- **THEN** the dialog shows its values and step summaries read-only with Delete, Close and "Save note" only

#### Scenario: Note of a skipped workout
- **WHEN** the user writes "Too tired" in the note of a skipped workout and presses "Save note"
- **THEN** the note is stored, and the workout is still skipped on its day

#### Scenario: Delete a past workout
- **WHEN** the user deletes that workout and confirms
- **THEN** it disappears from Monday without a page reload

#### Scenario: Past workout not draggable
- **WHEN** the user tries to drag a skipped workout from Monday
- **THEN** no drag starts

### Requirement: Preview of a past workout
The read-only dialog SHALL show the sport icon and name, the date, the status, duration and load as figures, the workout profile, the steps as blocks in their step color with length and target, repeats grouped with their count, and the note. Parts without a value SHALL be left out.

#### Scenario: Skipped intervals
- **WHEN** a skipped run of a warm-up, 5 times (1 km, 2 min rest) and a cool-down is opened
- **THEN** the dialog shows "Skipped", duration, load, the profile, and a block "5x", the sign directly beside the number, holding the interval and the rest

#### Scenario: Without steps
- **WHEN** a skipped padel session without steps is opened
- **THEN** the dialog shows sport, date, status and note, without an empty profile
