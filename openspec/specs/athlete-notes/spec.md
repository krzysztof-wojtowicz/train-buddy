# athlete-notes Specification

## Purpose

One text with the athlete's standing facts and preferences (availability, limits, habits, injuries) that every planning conversation starts from.

## Requirements

### Requirement: Notes text
The service SHALL store one plain text of at most 4000 characters with the time it was last saved. Saving SHALL replace the whole text; an empty text SHALL be allowed. It is user data, never changed by sync.

#### Scenario: Save and read
- **WHEN** a client saves "Max 8 h a week" and reads the notes
- **THEN** it gets that text and its save time

#### Scenario: Never saved
- **WHEN** no notes were ever saved
- **THEN** reading them gives an empty text and no save time

#### Scenario: Too long
- **WHEN** a client saves 4001 characters
- **THEN** the service answers with a validation error and keeps the former text

### Requirement: Notes card
Settings SHALL show an "Athlete notes" card with a labelled multi-line field, a muted "Notes for agents" at the right of its title row, and a Save button. Save SHALL be enabled only with unsaved changes, and a successful save SHALL be confirmed in the card.

#### Scenario: Edit the notes
- **WHEN** the user changes the text and presses Save
- **THEN** the card confirms the save, Save is disabled and the text is there after a reload

#### Scenario: Nothing to save
- **WHEN** the card shows the stored text unchanged
- **THEN** Save is disabled

#### Scenario: Empty notes
- **WHEN** no notes are stored
- **THEN** the field shows an example of what to write as its placeholder

#### Scenario: Save fails
- **WHEN** the save request fails
- **THEN** the card shows an error and keeps the typed text

#### Scenario: Notes unavailable
- **WHEN** the notes cannot be loaded
- **THEN** the card shows "Could not load notes" without a field, and the other cards still work

### Requirement: Notes refresh on return
When the user returns to the window, the card SHALL load the current notes, unless it holds unsaved changes.

#### Scenario: Changed by Claude
- **WHEN** Claude saves new notes and the user returns to Settings without unsaved changes
- **THEN** the card shows the new text

#### Scenario: Unsaved text kept
- **WHEN** the user has unsaved changes and returns to the window
- **THEN** the typed text stays
