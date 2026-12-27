# Spec Delta

## ADDED Requirements

### Requirement: Claude card
Settings SHALL show a "Claude" card that says the app has an MCP server, gives its address and the command that adds it to Claude Code with a copy button, says what Claude can read and change, and that the server answers only on the machine it runs on.

#### Scenario: Copy the command
- **WHEN** the user presses Copy
- **THEN** the full `claude mcp add` command is on the clipboard and the card confirms it

#### Scenario: Local only
- **WHEN** the card is shown
- **THEN** it says that the address works only on the server itself

## MODIFIED Requirements

### Requirement: Settings layout
Settings SHALL show its sections as shared cards under the "Settings" title: Sync, Athlete notes, Thresholds, Weather, Calendar and Claude. On a viewport at least 768 px wide the cards SHALL sit in two columns, Sync, Athlete notes and Weather on the left and Thresholds, Calendar and Claude on the right, below that in one.

#### Scenario: Desktop columns
- **WHEN** Settings is opened on a 1280 px viewport
- **THEN** the Sync and Thresholds cards are side by side and Athlete notes is directly below Sync

#### Scenario: Phone column
- **WHEN** Settings is opened on a 390 px viewport
- **THEN** the cards are stacked as Sync, Athlete notes, Weather, Thresholds, Calendar, Claude, without horizontal scrolling
