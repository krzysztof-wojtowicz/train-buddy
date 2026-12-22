# app-shell Specification

## Purpose

Defines the train-buddy web UI shell: language, visual theme, top-level navigation and installability. Feature screens plug into it.

## Requirements

### Requirement: English user interface
All user-facing text in the UI SHALL be in English. Dates, numbers and units SHALL use metric units and ISO-like week semantics (weeks start on Monday).

#### Scenario: Week starts on Monday
- **WHEN** any UI element renders a week
- **THEN** the week begins on Monday and ends on Sunday

#### Scenario: Metric units
- **WHEN** distances, speeds or elevations are displayed
- **THEN** they use kilometers or meters, km/h or min/km, and meters respectively

### Requirement: Dark theme
The UI SHALL use a dark color theme by default, based on a single shared set of design tokens (colors, spacing, typography). Text and interactive elements SHALL meet WCAG AA contrast against their backgrounds. The palette SHALL define a background, layered surfaces, text and muted text, a primary and an accent color, success, danger and warning colors, chart series colors and one color per sport family. Screens SHALL use only these tokens for color.

#### Scenario: Default appearance
- **WHEN** the app is opened for the first time
- **THEN** it renders with the dark theme

#### Scenario: Contrast
- **WHEN** body text is rendered on the base background
- **THEN** its contrast ratio is at least 4.5:1

#### Scenario: Semantic colors are readable
- **WHEN** muted text, primary, accent, success, danger or warning text is rendered on the base background or on a surface
- **THEN** its contrast ratio is at least 4.5:1

#### Scenario: Primary button label is readable
- **WHEN** a label is rendered on the primary color
- **THEN** its contrast ratio is at least 4.5:1

#### Scenario: Chart and sport colors are distinguishable from the background
- **WHEN** a chart series or sport color is drawn on the base background or on a surface
- **THEN** its contrast ratio is at least 3:1

### Requirement: Top-level navigation
The shell SHALL provide persistent navigation to Dashboard, Activities, Planner and Settings. Each destination SHALL have its own URL. Destinations not yet implemented SHALL show a minimal placeholder. Each destination SHALL show an icon next to its label. On desktop the navigation SHALL show the "train_buddy" wordmark above the destinations.

#### Scenario: Navigate between sections
- **WHEN** the user selects Activities in the navigation
- **THEN** the URL changes to the Activities route, its view is shown and the navigation marks it as active

#### Scenario: Reload keeps location
- **WHEN** the user reloads the browser on the Planner route
- **THEN** the Planner view is shown again

#### Scenario: Destinations have icons and labels
- **WHEN** the navigation is rendered
- **THEN** Dashboard, Activities, Planner and Settings each show an icon and a text label, Settings uses a gear icon, and the icons are hidden from assistive technology

#### Scenario: Wordmark on desktop
- **WHEN** the app is opened on a viewport at least 768 px wide
- **THEN** the sidebar shows the "train_buddy" wordmark above the destinations

### Requirement: Responsive layout
The shell SHALL be usable on phone screens (from 360 px width) and on desktop. Navigation SHALL adapt to the screen size, e.g. a bottom bar on mobile and a sidebar on desktop. The navigation SHALL always stay above the page content, charts included.

#### Scenario: Phone viewport
- **WHEN** the app is opened on a 390 px wide viewport
- **THEN** all navigation destinations are reachable without horizontal scrolling

#### Scenario: Navigation above charts
- **WHEN** the user scrolls an activity's charts under the bottom navigation bar on a 360 px wide viewport
- **THEN** the navigation bar stays visible and no chart is drawn over it

### Requirement: Installable web app
The UI SHALL be installable as a Progressive Web App, with a manifest, icons and a dark theme color. When installed it SHALL open in standalone mode.

#### Scenario: Add to home screen
- **WHEN** the user installs the app from a mobile browser over HTTPS
- **THEN** it appears on the home screen with the train-buddy icon and opens without browser chrome

### Requirement: Backend connectivity indicator
The shell SHALL show an unobtrusive indicator when the backend cannot be reached, for example when the VPN is disconnected.

#### Scenario: Backend unreachable
- **WHEN** API requests fail because the server is unreachable
- **THEN** the shell shows an "offline" indicator, which disappears once the backend responds again

### Requirement: Typography
The UI SHALL use one text typeface for copy and one monospaced typeface for numeric values (metrics, durations, distances, chart axes). Numeric values SHALL use equal-width digits so columns of numbers align; units next to a value SHALL use the text typeface. Both typefaces SHALL be served by the app itself, so they render without internet access.

#### Scenario: Numbers align in columns
- **WHEN** a list shows durations or distances of several activities in one column
- **THEN** the digits are rendered in the monospaced typeface with equal widths and the unit in the text typeface

#### Scenario: Fonts work offline
- **WHEN** the app loads its styles
- **THEN** every font file is requested from the app's own origin and none from a third-party host

### Requirement: Shared buttons
Every action button in the UI SHALL use one shared button style with four variants: primary (the main action of a screen), secondary, ghost (low-emphasis actions such as "Add") and danger (destructive actions). Variants SHALL differ in color only, not in size, shape or font. A disabled button SHALL look dimmed and SHALL NOT react to clicks. Clickable cards, such as planner workouts, are not action buttons.

#### Scenario: Same look on every screen
- **WHEN** the Save button of the activity detail, the Push button of the planner and the Save button of the workout form are rendered
- **THEN** they share the same primary style

#### Scenario: Destructive action
- **WHEN** the workout form shows Delete
- **THEN** it uses the danger variant, which is visually distinct from the primary variant

#### Scenario: Disabled button
- **WHEN** a button is disabled, for example Push while a push is running
- **THEN** it is dimmed and clicking it does nothing

### Requirement: Shared form fields
Text inputs, number inputs, selects and text areas SHALL share one style: the same height, border, radius, background and focus indication on every screen.

#### Scenario: Focused field
- **WHEN** the user focuses the comment field of the activity detail or the name field of the workout form
- **THEN** both show the same focus indication in the primary color

### Requirement: Shared single-choice toggle
Single-choice option groups (dashboard chart range, activity feel and RPE) SHALL use one shared segmented toggle. The selected option SHALL be visually marked and exposed to assistive technology as pressed. When the selection changes, the marker SHALL slide to the new option in under 250 ms, stretching toward it while it moves. When the user prefers reduced motion, the marker SHALL move without animation.

#### Scenario: Pick a chart range
- **WHEN** the user selects "1y" in the dashboard range toggle
- **THEN** "1y" is marked as selected and pressed, and the other options are not

#### Scenario: Marker slides
- **WHEN** the user selects another option in any segmented toggle
- **THEN** the selection marker moves from the old option to the new one with a short sliding animation

#### Scenario: Cleared selection
- **WHEN** the user clears a clearable toggle such as activity feel
- **THEN** no option is marked and no marker is shown

### Requirement: Status messages
Success, error and warning messages SHALL use one shared style per kind, colored with the matching semantic color. Error messages SHALL be announced to assistive technology as alerts, success messages as status updates.

#### Scenario: Error message
- **WHEN** saving activity feedback fails
- **THEN** "Could not save" is shown in the error style and announced as an alert

#### Scenario: Success message
- **WHEN** saving activity feedback succeeds
- **THEN** "Saved" is shown in the success style and announced as a status update

### Requirement: Chart style
All line charts SHALL be drawn without a background grid and without point markers, with smoothed lines. Hovering a chart SHALL show a vertical line at the cursor position and a dot on each line series at that position, filled with that series' line color; there SHALL be no horizontal cursor line. A value with no neighbouring value on either side SHALL still be visible as a single dot.

#### Scenario: Idle chart
- **WHEN** the dashboard fitness chart is rendered and not hovered
- **THEN** it shows smoothed lines with no grid lines and no point markers

#### Scenario: Hover
- **WHEN** the user hovers a day on any line chart
- **THEN** a vertical line and one dot per line series appear at that day, each dot filled with its line's color, and no horizontal line is shown

#### Scenario: Isolated value
- **WHEN** a wellness measure has a value on one day with no value on the days before and after it
- **THEN** that value is shown as a dot

### Requirement: Smooth chart cursor
On every line chart the vertical cursor line and its dots SHALL glide to a new position with a short transition instead of jumping. When the user prefers reduced motion, they SHALL move without transition.

#### Scenario: Dots glide
- **WHEN** the user moves the cursor from one day to the next on any line chart
- **THEN** the vertical line and the dots move to the new day with a short smooth transition

### Requirement: Stable chart legend
Every chart SHALL have a compact legend naming each series with its color and its value at the cursor, on one line where the chart is wide enough. Each legend entry SHALL keep a fixed position and width while values change or disappear.

#### Scenario: Legend stays put
- **WHEN** the user moves the cursor across a chart and the legend values change length, for example from 9.8 to 10.2
- **THEN** no legend entry changes its position
