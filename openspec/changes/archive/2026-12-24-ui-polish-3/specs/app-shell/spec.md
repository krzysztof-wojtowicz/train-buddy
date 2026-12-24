## MODIFIED Requirements

### Requirement: Top-level navigation
The shell SHALL provide persistent navigation to Dashboard, Planner, Activities, Stats and Health, in this order, each with its own URL and an icon next to its label; the Dashboard icon SHALL be a tiles glyph and differ from the Stats icon, which is a bar chart. Settings SHALL keep its own URL but SHALL NOT be a navigation destination; on Settings no destination is marked active. On desktop the "train_buddy" wordmark SHALL be shown above the destinations.

#### Scenario: Navigate between sections
- **WHEN** the user selects Activities
- **THEN** the URL changes to its route, its view is shown and it is marked active

#### Scenario: Reload keeps location
- **WHEN** the user reloads on the Planner route
- **THEN** the Planner is shown again

#### Scenario: Destinations have icons and labels
- **WHEN** the navigation is rendered
- **THEN** each destination shows an icon and a label, and icons are hidden from assistive technology

#### Scenario: Distinct dashboard and stats icons
- **WHEN** the navigation is rendered
- **THEN** the Dashboard and Stats entries show different icons

#### Scenario: Wordmark on desktop
- **WHEN** the app is opened on a viewport at least 768 px wide
- **THEN** the sidebar shows the "train_buddy" wordmark above the destinations

#### Scenario: Destination order
- **WHEN** the navigation is rendered
- **THEN** it lists Dashboard, Planner, Activities, Stats and Health in this order and no Settings entry

#### Scenario: Settings outside the bar
- **WHEN** the user opens the Settings URL
- **THEN** Settings is shown and no destination is marked active

#### Scenario: Five destinations on a phone
- **WHEN** the app is opened on a 360 px viewport
- **THEN** all five destinations fit in the bottom bar with their icons and labels
