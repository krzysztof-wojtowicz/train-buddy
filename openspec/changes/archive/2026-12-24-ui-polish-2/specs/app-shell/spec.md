## ADDED Requirements

### Requirement: Data changes animate in place
When the data behind a chart or table changes (a new range, a new group, new values), the shown shapes and numbers SHALL animate from their old state to the new one in about 300 ms and under 400 ms: bar heights and widths, scale windows and numbers tween, colors transition, and elements that appear or leave fade. No section SHALL swap its content abruptly or flash. Under reduced motion every change SHALL be immediate.

#### Scenario: Bars grow to new values
- **WHEN** a bar chart's data changes
- **THEN** each bar moves from its old height to its new height within 400 ms instead of jumping

#### Scenario: Reduced motion
- **WHEN** the user prefers reduced motion and the data changes
- **THEN** the new state is shown at once without animation

### Requirement: Fixed date range trigger width
On Stats and Health the date range picker trigger SHALL have a fixed width that fits the longest range label, so it keeps its size whatever range is picked.

#### Scenario: Fixed trigger width
- **WHEN** the Stats range changes from "12 weeks" to a custom range spanning two years
- **THEN** the picker trigger keeps the same width

## MODIFIED Requirements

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
- **THEN** the header, summary values, map, chart, zones and laps areas show placeholders

#### Scenario: Charts load after the detail
- **WHEN** the detail of an activity whose sport has no GPS has arrived but the streams have not
- **THEN** the header and summary show their values and the chart area still shows placeholders

#### Scenario: Planner loading
- **WHEN** the Planner is opened and its weeks have not arrived
- **THEN** the active week and the week rows show placeholders in the shape of day tiles

#### Scenario: Settings loading
- **WHEN** Settings is opened and the sync status has not arrived
- **THEN** each card shows placeholder lines in place of its values

### Requirement: Date range picker within the viewport
The shared date range picker SHALL open its calendar popover fully inside the visible viewport, with at least 8 px to each edge, whatever the trigger's position, the page's scroll position or a vertical scrollbar: shifted left when the trigger is near the right edge, and above the trigger when there is not enough room below. No ancestor's layout SHALL clip or offset the popover.

#### Scenario: Trigger at the right edge
- **WHEN** the picker in the Stats or Health header is opened on a 1280 px viewport with its trigger ending 16 px from the right edge
- **THEN** the popover's right edge is at least 8 px inside the viewport

#### Scenario: Phone viewport
- **WHEN** the picker is opened on a 360 px viewport
- **THEN** the whole popover is visible without horizontal scrolling

#### Scenario: Scrollbar shown
- **WHEN** the page has a vertical scrollbar and the picker at the right edge is opened
- **THEN** the popover's right edge is at least 8 px left of the scrollbar
