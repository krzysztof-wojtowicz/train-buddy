# Spec Delta

## MODIFIED Requirements

### Requirement: Save goals and notes
Write tools SHALL create a goal or update one by ID, status included, changing only the given fields, and SHALL replace the athlete notes with a new text.

#### Scenario: Goal from the chat
- **WHEN** a client saves an FTP goal of 280 W by 2027-06-01
- **THEN** the Dashboard shows it with its progress

#### Scenario: Note from the chat
- **WHEN** a client saves notes with the new line "No training on Fridays"
- **THEN** Settings and the next training context show the new text

#### Scenario: Race goal from the chat
- **WHEN** a client saves a `race` goal linked to an event, with or without a target finish time in seconds
- **THEN** it is stored and listed among the active goals
