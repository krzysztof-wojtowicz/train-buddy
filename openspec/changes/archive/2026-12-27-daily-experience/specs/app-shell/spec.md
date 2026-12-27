# Spec Delta

## ADDED Requirements

### Requirement: Smooth page change
Going to another page SHALL crossfade the page content in under 300 ms while the navigation stays in place. Changes within a page SHALL NOT trigger it. Under reduced motion or without browser support the page SHALL change at once.

#### Scenario: Change the page
- **WHEN** the user goes from Stats to Health
- **THEN** the old content fades into the new and the navigation card does not move

#### Scenario: Same page
- **WHEN** another week becomes active in the Planner
- **THEN** no page crossfade runs

#### Scenario: Reduced motion
- **WHEN** the user prefers reduced motion and changes the page
- **THEN** the new page is shown at once

### Requirement: Menu button shows the open page
Below 768 px the Menu button SHALL show the icon of the open page while that page is one of the menu, and the menu icon otherwise. Its accessible name SHALL stay "Menu" and name the open page.

#### Scenario: Page from the menu
- **WHEN** the user picks Stats in the menu
- **THEN** the Menu button shows the Stats icon

#### Scenario: Back to a main page
- **WHEN** the user then opens the Planner
- **THEN** the Menu button shows the menu icon again

### Requirement: Restrained visual style
A card SHALL NOT contain another bordered box, each card SHALL have at most one main figure size, and labels SHALL be in sentence case. Colors SHALL stand for a sport, zone, state or action only.

#### Scenario: No box in a box
- **WHEN** any page is shown
- **THEN** no bordered card lies inside another card

#### Scenario: Labels
- **WHEN** a card label is shown
- **THEN** it is in sentence case, not in capitals

## MODIFIED Requirements

### Requirement: Shared cards
Every card, the navigation and every activity tile SHALL use one shared card surface: surface background, border, large radius and padding from the design tokens. Every surface SHALL be opaque on a plain page background. A clickable card SHALL show one shared hover state.

#### Scenario: Same card on every screen
- **WHEN** the Dashboard week card, a Planner day tile and an Activities tile are rendered
- **THEN** they share the card style: border, radius and the opaque surface color

#### Scenario: Clickable card hover
- **WHEN** the pointer is over an activity tile on the Planner or the Activities screen
- **THEN** both show the same hover state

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
- **THEN** the whole page still shows placeholders (activity-log / Detail shown with its map)

#### Scenario: Planner loading
- **WHEN** the Planner is opened and its weeks have not arrived
- **THEN** the active week and the week rows show placeholders in the shape of day tiles

#### Scenario: Settings loading
- **WHEN** Settings is opened and the sync status has not arrived
- **THEN** each card shows placeholder lines in place of its values
