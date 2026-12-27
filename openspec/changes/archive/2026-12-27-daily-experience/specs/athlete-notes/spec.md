# Spec Delta

## MODIFIED Requirements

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
