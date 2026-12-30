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
The shell SHALL be usable from 360 px width to desktop, with the navigation as a low bar attached to the left, right and bottom edges below 768 px, and from 768 px as a full-height sidebar card separated by a small margin from the window edges. Its items SHALL stay clear of the device's home indicator, its background SHALL reach the bottom edge. The navigation SHALL always stay above page content, charts included, and SHALL NOT cover the end of a page.

#### Scenario: Phone viewport
- **WHEN** the app is opened on a 390 px viewport
- **THEN** all destinations are reachable without horizontal scrolling

#### Scenario: Navigation above charts
- **WHEN** the user scrolls activity charts under the navigation bar on a 360 px viewport
- **THEN** the bar stays visible and no chart is drawn over it

#### Scenario: Floating sidebar
- **WHEN** the app is opened on a 1280 px viewport
- **THEN** the sidebar is a card with a margin on every side to the window edge and the page content

#### Scenario: End of the page
- **WHEN** the user scrolls to the end of a page on a 390 px viewport
- **THEN** the last content is fully visible above the navigation bar

#### Scenario: Bar at the bottom edge
- **WHEN** the installed app is shown on an iPhone held upright
- **THEN** the bar reaches the bottom and side edges, no page content is visible below it, and its items are above the home indicator

#### Scenario: Phone on its side
- **WHEN** the app is shown on an 874 x 402 px viewport with side safe areas
- **THEN** the sidebar and the content are clear of the display cutout and nothing scrolls horizontally

### Requirement: Installable web app
The UI SHALL be an installable PWA (manifest, icons, dark theme color) that opens in standalone mode.

#### Scenario: Add to home screen
- **WHEN** the user installs the app from a mobile browser over HTTPS
- **THEN** it appears on the home screen as "runtime" with the runtime icon and opens without browser chrome

#### Scenario: Masked icon
- **WHEN** a platform crops the icon to a circle
- **THEN** the whole mark stays visible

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
Line charts SHALL have smoothed lines, no grid and no point markers. Hovering SHALL show a vertical cursor line and a dot per line series filled in its color, with no horizontal cursor line. The line and the dots SHALL follow the pointer at once, without a transition. A value without neighbours SHALL still show as a dot.

#### Scenario: Idle chart
- **WHEN** the fitness chart is rendered and not hovered
- **THEN** it shows smoothed lines without grid lines or point markers

#### Scenario: Hover
- **WHEN** the user hovers a day on any line chart
- **THEN** a vertical line and one dot per series in its color appear, and no horizontal line

#### Scenario: Isolated value
- **WHEN** a wellness measure has a value on one day with none on the days around it
- **THEN** that value is shown as a dot

#### Scenario: Cursor keeps up with the pointer
- **WHEN** the user moves the mouse quickly across a line chart, in Safari too
- **THEN** the line stays under the pointer and the dots on the nearest values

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
Every card, the navigation sidebar and every activity tile SHALL use one shared card surface: surface background, border, large radius and padding from the design tokens. Every surface SHALL be opaque on a plain page background. A clickable card SHALL show one shared hover state where the device can hover.

#### Scenario: Same card on every screen
- **WHEN** the Dashboard week card, a Planner day tile and an Activities tile are rendered
- **THEN** they share the card style: border, radius and the opaque surface color

#### Scenario: Clickable card hover
- **WHEN** the pointer is over an activity tile on the Planner or the Activities screen
- **THEN** both show the same hover state

### Requirement: Shared dialog
Every modal dialog SHALL use one shared style with a title, a body and an action footer with the primary action rightmost. The dialog itself, not a control in it, SHALL take focus when opened; it SHALL keep focus inside while open, close on Escape or a Close/Cancel button, and return focus to the control that opened it.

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
- **THEN** the active week and the compact weeks after it show placeholders in the shape they will have at that width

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
The shared date range picker SHALL open its calendar popover fully inside the visible viewport, with at least 8 px to each edge, whatever the trigger's position, the page's scroll position or a vertical scrollbar: shifted left when the trigger is near the right edge, and above the trigger when there is not enough room below. On a phone it SHALL be a bottom sheet instead (Option lists in one layer). No ancestor's layout SHALL clip or offset the popover.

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
Below 768 px the navigation bar SHALL show Dashboard, Planner, Activities and a Menu button. Menu SHALL expand the bar upwards in an animation of under 350 ms to show Stats, Health and Settings, and SHALL expose its expanded state. Choosing a destination, Escape, a press outside or Menu again SHALL close it. Closed, its destinations SHALL NOT be focusable. Under reduced motion it SHALL open and close at once.

#### Scenario: Open the menu
- **WHEN** the user presses Menu on a 390 px viewport
- **THEN** the bar grows upwards and shows Stats, Health and Settings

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

### Requirement: Dialogs on a phone
On a phone (narrower than 768 px or lower than 480 px) a dialog SHALL be as wide as the screen and attached to its bottom edge. Its header and its action footer SHALL stay visible while only its body scrolls. At every size the content SHALL NOT change the dialog's width or make it scroll horizontally.

#### Scenario: Long dialog
- **WHEN** a workout with ten steps is open on a 402 x 874 px viewport and the user scrolls its body to the end
- **THEN** the title and Save stay visible and the page behind has not moved

#### Scenario: Width stays
- **WHEN** the user opens a step, changes its target and moves it into a repeat
- **THEN** the dialog keeps its width and nothing in it scrolls horizontally

#### Scenario: Phone on its side
- **WHEN** a dialog is open on an 874 x 402 px viewport
- **THEN** its title, its actions and a scrolling body are visible

### Requirement: Page behind a window is locked
While a modal dialog or a bottom sheet is open, the page behind it SHALL be neither pressable nor scrollable, and SHALL NOT shift when the window opens or closes.

#### Scenario: Scroll over the page
- **WHEN** a dialog is open and the user scrolls with the pointer or a finger outside it, or past the end of its body
- **THEN** the page behind stays where it was

#### Scenario: Close the window
- **WHEN** the dialog is closed
- **THEN** the page is at its former scroll position and scrolls again

#### Scenario: No sideways shift
- **WHEN** a dialog opens on a desktop page with a visible scrollbar
- **THEN** the page content keeps its horizontal position

### Requirement: No field is focused on opening
Opening a dialog, popover or list by pointer or touch SHALL NOT focus a field, button or option in it, so no on-screen keyboard opens. The keyboard SHALL still reach every control: Tab goes to the first one, and the arrow keys enter a list.

#### Scenario: Open a dialog on a phone
- **WHEN** the user presses "Add goal" or "Add workout" on a phone
- **THEN** the dialog opens, none of its controls has focus and no on-screen keyboard is shown

#### Scenario: Tab after opening
- **WHEN** a dialog has just opened and the user presses Tab
- **THEN** its first control has focus

#### Scenario: Arrow key in a list
- **WHEN** a list was opened by pointer and the user presses ArrowDown
- **THEN** the selected option has focus, or the first one when none is selected

#### Scenario: List opened by keyboard
- **WHEN** the user opens the sport picker with ArrowDown
- **THEN** the selected option has focus

### Requirement: Option lists in one layer
Every option list, menu and calendar popover SHALL open above all other content, dialogs and the navigation included, uncut by any container, and SHALL scroll on its own when longer than its space. On a phone it SHALL be a sheet at the bottom edge with options at least 44 px high. A press outside or Escape SHALL close it alone, not the dialog around it.

#### Scenario: Sport filter on a phone
- **WHEN** the user opens the sport filter on Activities on a 402 x 874 px viewport and scrolls to the last sport
- **THEN** the last sport is fully visible above the bottom edge and can be picked

#### Scenario: List inside a dialog
- **WHEN** the user opens the sport picker in the workout dialog
- **THEN** the whole list is reachable and the dialog neither grows nor scrolls

#### Scenario: Escape closes the list first
- **WHEN** a list is open inside a dialog and the user presses Escape
- **THEN** the list closes, the dialog stays open and focus is on the list's trigger

#### Scenario: Near the bottom on a desktop
- **WHEN** a list opens from a trigger near the bottom of a 1512 x 982 px viewport
- **THEN** it opens upwards and stays at least 8 px inside the viewport

### Requirement: No hover effects on touch screens
Hover styles and hover actions SHALL apply only with a pointer that can hover. Touching or scrolling over an element SHALL NOT leave it in a hover state.

#### Scenario: Scroll over cards
- **WHEN** the user scrolls a touch screen with the finger on an activity tile
- **THEN** the tile looks the same during and after the scroll

#### Scenario: No unguarded hover style
- **WHEN** the style sheets of the app are checked
- **THEN** every hover rule applies only to devices that can hover

### Requirement: Charts follow a finger
On a touch screen, touching a chart or dragging sideways on it SHALL move its cursor to the finger with the same values as hovering. A vertical drag that starts on a chart SHALL scroll the page. After the finger lifts, the cursor SHALL stay until the user presses outside the chart.

#### Scenario: Drag along a chart
- **WHEN** the user puts a finger on the HRV chart and drags sideways over 10 days
- **THEN** the cursor and the values follow the finger day by day and the page does not scroll

#### Scenario: Scroll from a chart
- **WHEN** the user drags vertically starting on a chart
- **THEN** the page scrolls and the chart shows no cursor afterwards

#### Scenario: Read after lifting
- **WHEN** the finger is lifted
- **THEN** the cursor and its values stay, and a press outside the chart removes them

### Requirement: Toggle fits its container
A single-choice toggle SHALL never be wider than its container: its options SHALL be in one row wherever their labels fit, with less padding if needed. Otherwise they SHALL split into two rows of equal parts, an odd one centred, with no empty space on one side only. No label SHALL be cut or overlap.

#### Scenario: One row
- **WHEN** a toggle's labels fit its container in one row, in Safari as in Chrome
- **THEN** all options are in one row that fills the toggle

#### Scenario: Two equal rows
- **WHEN** ten options do not fit one row
- **THEN** they are shown as two rows of five

#### Scenario: Step types on a phone
- **WHEN** the step type toggle is shown in the workout dialog on a 402 px viewport
- **THEN** every type is readable inside its part and the marker is on the chosen one, in whichever row it is

### Requirement: Reference devices
Every page and dialog SHALL be usable on an iPhone 18 Pro held upright and on its side and on a 14-inch MacBook Pro: no horizontal page scroll, no text that overlaps or leaves its container, no control under the navigation or a safe area, and touch targets of at least 44 px in height on the phone for primary controls.

#### Scenario: Phone upright
- **WHEN** every page is opened on a 402 x 874 px touch viewport with a year of data
- **THEN** nothing scrolls horizontally, overlaps or is cut

#### Scenario: Phone on its side
- **WHEN** every page is opened on an 874 x 402 px touch viewport
- **THEN** nothing scrolls horizontally, overlaps or is cut, and the content is clear of the display cutout

#### Scenario: Laptop
- **WHEN** every page is opened on a 1512 x 982 px viewport
- **THEN** nothing scrolls horizontally, overlaps or is cut

### Requirement: Product name
The UI SHALL call the product "runtime", in lower case, wherever it shows its name, including the page title, the install name and a notification that arrives without a title.

#### Scenario: Page title
- **WHEN** any page is open
- **THEN** the browser tab is titled "runtime" and shows the runtime icon

#### Scenario: Notification without a title
- **WHEN** a notification arrives whose content cannot be read
- **THEN** it is shown with the title "runtime"

#### Scenario: Command for Claude
- **WHEN** the user opens the Claude card in Settings
- **THEN** the command adds the server under the name `runtime`

### Requirement: Signed-out indicator
When the login session has expired while the app is open, the shell SHALL say so and offer to sign in, instead of showing "offline". It SHALL NOT leave the page by itself, so unsaved input is not lost.

#### Scenario: Session expires
- **WHEN** requests are redirected to the login page
- **THEN** the shell shows "Signed out" with a sign-in button and no "offline" indicator

#### Scenario: Sign in again
- **WHEN** the user presses the button
- **THEN** the page is loaded again, which leads to the login and back to the app

### Requirement: Installable behind a login
The app SHALL be installable with its name and icon when its address needs a login.

#### Scenario: Manifest request
- **WHEN** a signed-in browser loads the manifest
- **THEN** it sends its cookies, so the login does not block it

#### Scenario: Install on an iPhone
- **WHEN** a signed-in user adds the app to the Home Screen
- **THEN** it has the runtime name and icon and opens without browser controls
