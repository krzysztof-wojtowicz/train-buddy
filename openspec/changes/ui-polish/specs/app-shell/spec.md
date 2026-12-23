## ADDED Requirements

### Requirement: Date range picker within the viewport
The shared date range picker SHALL open its calendar popover fully inside the viewport, with at least 8 px to each edge, whatever the trigger's position: shifted left when the trigger is near the right edge, and above the trigger when there is not enough room below.

#### Scenario: Trigger at the right edge
- **WHEN** the picker in the Stats or Health header is opened on a 1280 px viewport with its trigger ending 16 px from the right edge
- **THEN** the popover's right edge is at least 8 px inside the viewport

#### Scenario: Phone viewport
- **WHEN** the picker is opened on a 360 px viewport
- **THEN** the whole popover is visible without horizontal scrolling
