# Spec Delta

## ADDED Requirements

### Requirement: Sliding navigation marker
The active destination SHALL be marked by one marker that slides to the new destination on a page change in under 300 ms, its leading edge first, like the shared single-choice toggle. On first load it SHALL appear in place. Under reduced motion it SHALL move at once.

#### Scenario: Marker slides to the new page
- **WHEN** the user goes from Dashboard to Activities
- **THEN** one marker moves from the Dashboard icon to the Activities icon

#### Scenario: Marker reaches Settings
- **WHEN** the user opens Settings on a desktop viewport
- **THEN** the marker moves to the Settings icon at the bottom of the sidebar

#### Scenario: Marker on first load
- **WHEN** the app is opened on the Planner
- **THEN** the marker is on the Planner icon without sliding there

#### Scenario: Marker with reduced motion
- **WHEN** the user prefers reduced motion and changes the page
- **THEN** the marker is on the new destination at once

### Requirement: Phone menu
Below 768 px the navigation card SHALL show Dashboard, Planner, Activities and a Menu button. Menu SHALL expand the card upwards in an animation of under 350 ms to show Stats, Health and Settings, and SHALL expose its expanded state. Choosing a destination, Escape, a press outside or Menu again SHALL close it. Closed, its destinations SHALL NOT be focusable. Under reduced motion it SHALL open and close at once.

#### Scenario: Open the menu
- **WHEN** the user presses Menu on a 390 px viewport
- **THEN** the card grows upwards and shows Stats, Health and Settings

#### Scenario: Pick from the menu
- **WHEN** the menu is open and the user presses Stats
- **THEN** Stats is shown and the menu closes

#### Scenario: Close with Escape
- **WHEN** the menu is open and the user presses Escape
- **THEN** it closes and focus is on Menu

#### Scenario: Press outside
- **WHEN** the menu is open and the user presses the page
- **THEN** it closes

#### Scenario: Menu page is active
- **WHEN** Health is shown on a 390 px viewport
- **THEN** the marker is on Menu, and Health is marked active inside it

### Requirement: Icon navigation
The shell SHALL provide persistent icon-only navigation to Dashboard, Planner, Activities, Stats, Health and Settings, in this order, each with its own URL, an accessible name and a tooltip. No wordmark SHALL be shown. The Dashboard icon SHALL be a tiles glyph, the Stats icon a bar chart and the Health icon a heart with a pulse line. From 768 px Settings SHALL sit at the bottom of the sidebar, apart from the others.

#### Scenario: Navigate between sections
- **WHEN** the user selects Activities
- **THEN** the URL changes to its route, its view is shown and it is marked active

#### Scenario: Reload keeps location
- **WHEN** the user reloads on the Planner route
- **THEN** the Planner is shown again

#### Scenario: Distinct dashboard and stats icons
- **WHEN** the navigation is rendered
- **THEN** the Dashboard and Stats entries show different icons

#### Scenario: Icons with accessible names
- **WHEN** the navigation is rendered
- **THEN** each destination shows only an icon, has its name for assistive technology and as a tooltip, and the icon itself is hidden from assistive technology

#### Scenario: Destination order with Settings
- **WHEN** the navigation is rendered on a 1280 px viewport
- **THEN** it lists Dashboard, Planner, Activities, Stats and Health from the top and Settings at the bottom

#### Scenario: Settings is a destination
- **WHEN** the user opens the Settings URL
- **THEN** Settings is shown and marked active

## MODIFIED Requirements

### Requirement: Responsive layout
The shell SHALL be usable from 360 px width to desktop, with the navigation as a floating card in the shared card style, separated by a small margin from the window edges: at the bottom below 768 px, as a full-height sidebar from 768 px. It SHALL stay clear of the device's home indicator. The navigation SHALL always stay above page content, charts included, and SHALL NOT cover the end of a page.

#### Scenario: Phone viewport
- **WHEN** the app is opened on a 390 px viewport
- **THEN** all destinations are reachable without horizontal scrolling

#### Scenario: Navigation above charts
- **WHEN** the user scrolls activity charts under the navigation card on a 360 px viewport
- **THEN** the card stays visible and no chart is drawn over it

#### Scenario: Floating sidebar
- **WHEN** the app is opened on a 1280 px viewport
- **THEN** the sidebar is a card with a margin on every side to the window edge and the page content

#### Scenario: End of the page
- **WHEN** the user scrolls to the end of a page on a 390 px viewport
- **THEN** the last content is fully visible above the navigation card

### Requirement: Stable chart legend
Every chart SHALL have, except the Dashboard form chart whose tiles show the values, a compact legend with each series' color, name and cursor value, on one line where wide enough. Each entry SHALL keep a fixed position and width while values change or disappear.

#### Scenario: Legend stays put
- **WHEN** the cursor moves and a legend value changes length, e.g. 9.8 to 10.2
- **THEN** no legend entry moves

### Requirement: Shared cards
Every card on the Dashboard and the Planner (form widget, Recovery, Last activity, Next workout, week card, calendar, Goals, day tiles), the navigation and every activity tile SHALL use one shared card surface: surface background, border, large radius and padding from the design tokens. While the Dashboard is shown its surface SHALL be slightly translucent (dashboard / Animated backdrop). A clickable card SHALL show one shared hover state.

#### Scenario: Same card on every screen
- **WHEN** the Dashboard week card, a Planner day tile and an Activities tile are rendered
- **THEN** they share the card style: border, radius and the surface color

#### Scenario: Clickable card hover
- **WHEN** the pointer is over an activity tile on the Planner or the Activities screen
- **THEN** both show the same hover state

## REMOVED Requirements

### Requirement: Top-level navigation
**Reason**: Labels and wordmark are gone and Settings is a destination again.
**Migration**: See "Icon navigation".
