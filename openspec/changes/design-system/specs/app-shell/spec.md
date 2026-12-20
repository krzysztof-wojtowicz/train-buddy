# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
Single-choice option groups (dashboard chart range, activity feel and RPE) SHALL use one shared segmented toggle. The selected option SHALL be visually marked and exposed to assistive technology as pressed.

#### Scenario: Pick a chart range
- **WHEN** the user selects "1y" in the dashboard range toggle
- **THEN** "1y" is marked as selected and pressed, and the other options are not

### Requirement: Status messages
Success, error and warning messages SHALL use one shared style per kind, colored with the matching semantic color. Error messages SHALL be announced to assistive technology as alerts, success messages as status updates.

#### Scenario: Error message
- **WHEN** saving activity feedback fails
- **THEN** "Could not save" is shown in the error style and announced as an alert

#### Scenario: Success message
- **WHEN** saving activity feedback succeeds
- **THEN** "Saved" is shown in the success style and announced as a status update

### Requirement: Chart style
All line charts SHALL be drawn without a background grid and without point markers, with smoothed lines. Hovering a chart SHALL show a vertical line at the cursor position and a dot on each series at that position; there SHALL be no horizontal cursor line. A value with no neighbouring value on either side SHALL still be visible as a single dot.

#### Scenario: Idle chart
- **WHEN** the dashboard fitness chart is rendered and not hovered
- **THEN** it shows smoothed lines with no grid lines and no point markers

#### Scenario: Hover
- **WHEN** the user hovers a day on any line chart
- **THEN** a vertical line and one dot per series appear at that day, and no horizontal line is shown

#### Scenario: Isolated value
- **WHEN** a wellness measure has a value on one day with no value on the days before and after it
- **THEN** that value is shown as a dot
