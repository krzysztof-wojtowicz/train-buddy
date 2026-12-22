# Spec Delta

## MODIFIED Requirements

### Requirement: Responsive layout
The shell SHALL be usable on phone screens (from 360 px width) and on desktop. Navigation SHALL adapt to the screen size, e.g. a bottom bar on mobile and a sidebar on desktop. The navigation SHALL always stay above the page content, charts included.

#### Scenario: Phone viewport
- **WHEN** the app is opened on a 390 px wide viewport
- **THEN** all navigation destinations are reachable without horizontal scrolling

#### Scenario: Navigation above charts
- **WHEN** the user scrolls an activity's charts under the bottom navigation bar on a 360 px wide viewport
- **THEN** the navigation bar stays visible and no chart is drawn over it
