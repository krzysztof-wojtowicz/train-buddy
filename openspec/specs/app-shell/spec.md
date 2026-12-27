# app-shell Specification

## Purpose

The web UI shell: language, theme and shared UI primitives, navigation and installability. Feature screens plug into it.

## Requirements

### Requirement: English user interface
All UI text SHALL be in English, with metric units and weeks starting on Monday.

#### Scenario: Week starts on Monday
- **WHEN** any UI element renders a week
- **THEN** it runs Monday to Sunday

#### Scenario: Metric units
- **WHEN** distances, speeds or elevations are displayed
- **THEN** they use km or m, km/h or min/km, and m

### Requirement: Dark theme
The UI SHALL use a dark theme by default from one shared set of design tokens (colors, spacing, typography), meeting WCAG AA contrast. The palette SHALL define background, layered surfaces, text, muted text, primary, accent, success, danger, warning, chart series colors and one color per sport family. Screens SHALL use only these tokens for color.

#### Scenario: Default appearance
- **WHEN** the app is opened for the first time
- **THEN** it renders in the dark theme

#### Scenario: Contrast
- **WHEN** body text is rendered on the base background
- **THEN** its contrast is at least 4.5:1

#### Scenario: Semantic colors are readable
- **WHEN** muted, primary, accent, success, danger or warning text is on the background or a surface
- **THEN** its contrast is at least 4.5:1

#### Scenario: Primary button label is readable
- **WHEN** a label is on the primary color
- **THEN** its contrast is at least 4.5:1

#### Scenario: Chart and sport colors are distinguishable from the background
- **WHEN** a chart series or sport color is drawn on the background or a surface
- **THEN** its contrast is at least 3:1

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

### Requirement: Installable web app
The UI SHALL be an installable PWA (manifest, icons, dark theme color) that opens in standalone mode.

#### Scenario: Add to home screen
- **WHEN** the user installs the app from a mobile browser over HTTPS
- **THEN** it appears on the home screen with the train-buddy icon and opens without browser chrome

### Requirement: Backend connectivity indicator
The shell SHALL show an unobtrusive indicator while the backend is unreachable (e.g. VPN down).

#### Scenario: Backend unreachable
- **WHEN** API requests fail because the server is unreachable
- **THEN** an "offline" indicator is shown until the backend responds again

### Requirement: Typography
The UI SHALL use one text typeface and one monospaced typeface with equal-width digits for numeric values (metrics, durations, distances, axes); units SHALL use the text typeface. Both SHALL be self-hosted.

#### Scenario: Numbers align in columns
- **WHEN** a list shows durations or distances in one column
- **THEN** digits use the monospaced typeface with equal widths and units the text typeface

#### Scenario: Fonts work offline
- **WHEN** the app loads its styles
- **THEN** every font is requested from the app's own origin

### Requirement: Shared buttons
Every action button SHALL use one shared style with variants primary, secondary, ghost (low emphasis, e.g. "Add") and danger (destructive), differing in color only. A disabled button SHALL look dimmed and SHALL NOT react to clicks. Clickable cards (e.g. planner workouts) are not action buttons.

#### Scenario: Same look on every screen
- **WHEN** the activity detail Save, planner Push and workout form Save buttons are rendered
- **THEN** they share the primary style

#### Scenario: Destructive action
- **WHEN** the workout form shows Delete
- **THEN** it uses the danger variant, distinct from primary

#### Scenario: Disabled button
- **WHEN** a button is disabled, e.g. Push while a push runs
- **THEN** it is dimmed and clicking does nothing

### Requirement: Shared form fields
Text and number inputs, selects and text areas SHALL share one style (height, border, radius, background, focus indication).

#### Scenario: Focused field
- **WHEN** the user focuses the activity comment field or the workout name field
- **THEN** both show the same primary-colored focus indication

### Requirement: Shared single-choice toggle
Single-choice option groups (dashboard range, chart axis, activity feel and RPE) SHALL use one shared segmented control. The selected option SHALL be marked and exposed as pressed. On change, the marker SHALL slide to the new option in under 250 ms, stretching while it moves, and without animation under reduced motion.

#### Scenario: Pick a chart range
- **WHEN** the user selects "1y" in the dashboard range toggle
- **THEN** "1y" is marked as selected and pressed, and the other options are not

#### Scenario: Marker slides
- **WHEN** the user selects another option
- **THEN** the marker slides from the old option to the new one

#### Scenario: Cleared selection
- **WHEN** the user clears a clearable toggle such as activity feel
- **THEN** no option is marked and no marker is shown

### Requirement: Status messages
Success, error and warning messages SHALL use one shared style per kind in the matching semantic color. Errors SHALL be announced as alerts, successes as status updates.

#### Scenario: Error message
- **WHEN** saving activity feedback fails
- **THEN** "Could not save" is shown in the error style and announced as an alert

#### Scenario: Success message
- **WHEN** saving activity feedback succeeds
- **THEN** "Saved" is shown in the success style and announced as a status update

### Requirement: Chart style
Line charts SHALL have smoothed lines, no grid and no point markers. Hovering SHALL show a vertical cursor line and a dot per line series filled in its color, with no horizontal cursor line; both SHALL glide to a new position, or move at once under reduced motion. A value without neighbours SHALL still show as a dot.

#### Scenario: Idle chart
- **WHEN** the fitness chart is rendered and not hovered
- **THEN** it shows smoothed lines without grid lines or point markers

#### Scenario: Hover
- **WHEN** the user hovers a day on any line chart
- **THEN** a vertical line and one dot per series in its color appear, and no horizontal line

#### Scenario: Isolated value
- **WHEN** a wellness measure has a value on one day with none on the days around it
- **THEN** that value is shown as a dot

#### Scenario: Dots glide
- **WHEN** the user moves the cursor to the next day on any line chart
- **THEN** the line and dots move there with a short smooth transition

### Requirement: Stable chart legend
Every chart SHALL have, except the Dashboard form chart whose tiles show the values, a compact legend with each series' color, name and cursor value, on one line where wide enough. Each entry SHALL keep a fixed position and width while values change or disappear.

#### Scenario: Legend stays put
- **WHEN** the cursor moves and a legend value changes length, e.g. 9.8 to 10.2
- **THEN** no legend entry moves

### Requirement: Sport icons
Every catalog sport SHALL have an icon in one shared line style, falling back to the `other` icon.

#### Scenario: Sport without icon
- **WHEN** a sport key has no icon of its own
- **THEN** the `other` icon is shown

### Requirement: Shared cards
Every card, the navigation and every activity tile SHALL use one shared card surface: surface background, border, large radius and padding from the design tokens. Every surface SHALL be opaque on a plain page background. A clickable card SHALL show one shared hover state.

#### Scenario: Same card on every screen
- **WHEN** the Dashboard week card, a Planner day tile and an Activities tile are rendered
- **THEN** they share the card style: border, radius and the opaque surface color

#### Scenario: Clickable card hover
- **WHEN** the pointer is over an activity tile on the Planner or the Activities screen
- **THEN** both show the same hover state

### Requirement: Shared dialog
Every modal dialog SHALL use one shared style with a title, a body and an action footer with the primary action rightmost. It SHALL take focus when opened, keep focus inside while open, close on Escape or a Close/Cancel button, and return focus to the control that opened it.

#### Scenario: Open and close by keyboard
- **WHEN** the user opens the workout dialog and presses Escape
- **THEN** the dialog closes, nothing is saved and focus returns to the control that opened it

#### Scenario: Dialog layout
- **WHEN** the workout dialog is shown
- **THEN** it has the title "Add workout" or "Edit workout" and Save as the rightmost footer action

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
