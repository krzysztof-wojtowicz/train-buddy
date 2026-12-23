## MODIFIED Requirements

### Requirement: Settings button on the Dashboard
The Dashboard header SHALL show a gear icon button right of the "Dashboard" title, labelled "Settings" for assistive technology, that opens Settings. It SHALL be a square icon button with a border in the shared button style, vertically centered with the title. It SHALL be shown in every Dashboard state, the empty state included.

#### Scenario: Open Settings
- **WHEN** the user presses the gear next to the Dashboard title
- **THEN** the Settings screen opens at its URL

#### Scenario: Gear in the empty state
- **WHEN** the Dashboard has no activities
- **THEN** the gear button is still shown

#### Scenario: Gear looks like a button
- **WHEN** the Dashboard header is rendered
- **THEN** the gear is a square bordered button in the shared button style, vertically centered with the "Dashboard" title
