# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

### Requirement: Shared dialog
Every modal dialog SHALL use one shared style with a title, a body and an action footer with the primary action rightmost. The dialog itself, not a control in it, SHALL take focus when opened; it SHALL keep focus inside while open, close on Escape or a Close/Cancel button, and return focus to the control that opened it.

#### Scenario: Open and close by keyboard
- **WHEN** the user opens the workout dialog and presses Escape
- **THEN** the dialog closes, nothing is saved and focus returns to the control that opened it

#### Scenario: Dialog layout
- **WHEN** the workout dialog is shown
- **THEN** it has the title "Add workout" or "Edit workout" and Save as the rightmost footer action

### Requirement: Shared cards
Every card, the navigation sidebar and every activity tile SHALL use one shared card surface: surface background, border, large radius and padding from the design tokens. Every surface SHALL be opaque on a plain page background. A clickable card SHALL show one shared hover state where the device can hover.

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
- **THEN** the active week and the compact weeks after it show placeholders in the shape they will have at that width

#### Scenario: Settings loading
- **WHEN** Settings is opened and the sync status has not arrived
- **THEN** each card shows placeholder lines in place of its values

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
