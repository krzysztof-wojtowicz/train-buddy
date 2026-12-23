# Spec Delta

## ADDED Requirements

### Requirement: Skeleton placeholders
While a screen region waits for its data, it SHALL show placeholder blocks in the shape and size of the content it will hold (cards, figures, chart areas, rows), in the surface tones of the design tokens. No spinner or empty gap SHALL be shown for loading data.

#### Scenario: Dashboard loading
- **WHEN** the Dashboard is opened and its requests have not resolved yet
- **THEN** the form tiles, Recovery, Last activity, week card, calendar and fitness chart each show a placeholder of their own shape, and no spinner is shown

#### Scenario: Activities first page loading
- **WHEN** the Activities screen is opened and the first page has not arrived
- **THEN** a column of placeholder tiles in the size of activity tiles is shown

#### Scenario: Loading more activities
- **WHEN** the user scrolls to the end of the list and the next page is requested
- **THEN** placeholder tiles are shown below the last tile until the page arrives

#### Scenario: Activity detail loading
- **WHEN** an activity detail is opened and its detail has not arrived
- **THEN** the header, summary values, chart, zones and laps areas show placeholders

#### Scenario: Charts load after the detail
- **WHEN** the detail has arrived but the streams have not
- **THEN** the header and summary show their values and the chart and map areas still show placeholders

#### Scenario: Planner loading
- **WHEN** the Planner is opened and its weeks have not arrived
- **THEN** the active week and the week rows show placeholders in the shape of day tiles

#### Scenario: Settings loading
- **WHEN** Settings is opened and the sync status has not arrived
- **THEN** each card shows placeholder lines in place of its values

### Requirement: Placeholder animation
Placeholders SHALL share one light shimmer animation from the design tokens. With reduced motion requested, they SHALL be static.

#### Scenario: Shimmer
- **WHEN** a placeholder is shown
- **THEN** it uses the shared shimmer animation

#### Scenario: Reduced motion
- **WHEN** the user prefers reduced motion
- **THEN** placeholders are shown without animation

### Requirement: Content replaces its placeholder
When data arrives, the content SHALL take the place of its placeholder without moving the regions around it. When the load fails, the placeholder SHALL be replaced by the region's error message.

#### Scenario: Content arrives in place
- **WHEN** the Recovery data arrives
- **THEN** the Recovery card replaces its placeholder and the cards below keep their position

#### Scenario: Load fails
- **WHEN** the activity list request fails
- **THEN** the placeholders are removed and "Could not load activities" is shown

### Requirement: Actions keep a busy button
An action whose result has no predictable shape SHALL show its busy state on its own button instead of a placeholder.

#### Scenario: Sync now running
- **WHEN** the user presses "Sync now"
- **THEN** the button is disabled while the sync runs and no placeholder or spinner is shown
