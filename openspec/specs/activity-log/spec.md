# activity-log Specification

## Purpose

Browse the imported activities: a filterable list, a detail view (summary, map, edit mode) and the read API behind them.

## Requirements

### Requirement: Activity list API
The service SHALL return non-hidden activities newest first, in pages of a client-chosen size (default 50, max 200), each with ID, name, UTC start time, local UTC offset, effective sport, distance, moving time, elevation gain, average heart rate, effective RPE and feel (empty when not set), track thumbnail and profile (activity-segments / Activity profile).

#### Scenario: Newest first in pages
- **WHEN** a client requests the first page of 2 activities while 3 are stored
- **THEN** the response holds the 2 newest, newest first, and indicates more are available

#### Scenario: Next page
- **WHEN** the client requests the following page
- **THEN** it holds the remaining oldest activity and indicates no more are available

#### Scenario: Page size too large
- **WHEN** a client requests a page size above 200
- **THEN** the service answers with a validation error

#### Scenario: Hidden activity not listed
- **WHEN** one of 3 stored activities is hidden
- **THEN** the list holds only the other 2

#### Scenario: Profile in the list
- **WHEN** a stored run without laps has 3 detected segments
- **THEN** its entry holds a profile of 3 segments with type, duration and intensity

#### Scenario: Feedback in the list
- **WHEN** a stored run has a source RPE of 5, a user RPE of 7 and no feel
- **THEN** its entry has RPE 7 and an empty feel

### Requirement: Filter activities by sport
The list API SHALL accept a sport key or a sport family and return only activities whose effective sport (after any override) is that sport or in that family. Giving both SHALL be a validation error.

#### Scenario: Filter by sport
- **WHEN** a client filters by `ride` while rides and runs are stored
- **THEN** only the rides are returned

#### Scenario: Filter respects overrides
- **WHEN** a `Run` activity is overridden to `orienteering` and a client filters by `orienteering`
- **THEN** it is returned, and not when filtering by `run`

#### Scenario: Unknown sport in filter
- **WHEN** a client filters by a sport key not in the catalog
- **THEN** the service answers with a validation error

#### Scenario: Filter by family
- **WHEN** a client filters by the `ride` family while a road ride, a gravel ride and a run are stored
- **THEN** both rides are returned and the run is not

#### Scenario: Unknown family in filter
- **WHEN** a client filters by a family no catalog sport belongs to
- **THEN** the service answers with a validation error

#### Scenario: Sport and family together
- **WHEN** a client gives both a sport and a family
- **THEN** the service answers with a validation error

### Requirement: Activity detail API
The service SHALL return one non-hidden activity by ID with all summary values, effective sport, mapped sport, whether the sport is overridden, recording device, detail state, stream availability and feedback.

#### Scenario: Activity found
- **WHEN** a client requests an existing activity
- **THEN** the response holds its summary, sport information, device, detail state and feedback

#### Scenario: Activity not found
- **WHEN** a client requests an ID that is not stored
- **THEN** the service answers 404 with a JSON error

#### Scenario: Hidden activity not found
- **WHEN** a client requests a hidden activity
- **THEN** the service answers 404 with a JSON error

### Requirement: Activity streams API
The service SHALL return all stored channels of one activity at once, all of equal length, with missing samples as null and channels the recording lacks absent.

#### Scenario: Streams of a GPS ride
- **WHEN** a client requests the streams of a ride recorded with GPS, heart rate and power
- **THEN** the response has time, latitude, longitude, altitude, distance, heart rate, power and speed channels of equal length

#### Scenario: Missing samples
- **WHEN** the stored heart rate channel has a gap
- **THEN** the samples in the gap are null

#### Scenario: Activity without streams
- **WHEN** the activity has no recording or its details are not downloaded yet
- **THEN** the service answers 404 with a JSON error

### Requirement: Activities screen
The Activities screen SHALL list activities newest first as tiles, load more at the end of the list, and filter by name, date range and sport.

#### Scenario: Browse the list
- **WHEN** the user opens Activities with stored activities
- **THEN** the newest are listed as tiles with local date, name, sport icon, distance and duration

#### Scenario: Load more
- **WHEN** the user scrolls to the end and more activities exist
- **THEN** the next ones are appended without a page reload

#### Scenario: Filter on screen
- **WHEN** the user picks a sport in the filter
- **THEN** only activities of that sport are listed

#### Scenario: No feedback marker
- **WHEN** an activity has no feedback
- **THEN** its tile carries no "no feedback" marker and looks like any other tile

#### Scenario: No activities
- **WHEN** no activities are stored
- **THEN** the screen says so and points to Settings for the sync status

#### Scenario: No match
- **WHEN** the filters match no activity
- **THEN** the screen says so and offers to clear the filters

### Requirement: Activity detail screen
Selecting an activity SHALL open its detail at its own URL. The header SHALL show the sport family marker and sport icon left of the name, with the local start date and time and the device name (no icon) above it. Below, the available summary values SHALL be shown in metric units, each as a small muted label above its value: distance, moving and elapsed time, speed (km/h) or pace (min/km, run family), elevation gain, average and max heart rate, average power and load.

#### Scenario: Open detail
- **WHEN** the user selects an activity in the list
- **THEN** the URL changes to its detail route and its summary is shown

#### Scenario: Pace for running sports
- **WHEN** the detail of a run-family activity is shown
- **THEN** its average speed is shown as pace in min/km

#### Scenario: Deep link to detail
- **WHEN** the user reloads on a detail route
- **THEN** the same activity is shown again

#### Scenario: Header of a run
- **WHEN** the detail of "Morning Run" recorded on a Forerunner 965 is shown
- **THEN** a run-colored marker and the run icon are left of "Morning Run", and above it the local date, a dot and "Forerunner 965" without an icon

#### Scenario: Summary value with label above
- **WHEN** the detail of a 28.7 km run is shown
- **THEN** the muted label "Distance" is shown with "28.7 km" below it

#### Scenario: Missing values omitted
- **WHEN** the detail of a strength session without distance and elevation is shown
- **THEN** no distance, speed, pace or elevation is shown, and the other values are

### Requirement: Map of the track
The detail screen SHALL show a map with the GPS track, smoothed and drawn as a thick line, by default in the sport family color, when the streams have a position channel, and no map otherwise.

#### Scenario: Activity with GPS
- **WHEN** the detail of an activity with a position channel is shown
- **THEN** a map shows the full track fitted to the visible area

#### Scenario: Activity without GPS
- **WHEN** the detail of an indoor activity without position is shown
- **THEN** no map is shown and the rest of the detail is

#### Scenario: Track in sport color
- **WHEN** the detail of a ride with GPS is shown
- **THEN** the track is drawn in the ride family color

### Requirement: Change the sport of one activity
The service SHALL let a client set or clear an activity's sport override. In edit mode the detail screen SHALL offer a sport picker that sets it and, beside it while another sport than the mapped one is picked, a button that resets it. The screen SHALL NOT explain the mapping in text.

#### Scenario: Set override through the API
- **WHEN** a client sets the sport of a `Run` activity to `orienteering`
- **THEN** its effective sport is `orienteering` and it is reported as overridden

#### Scenario: Clear override through the API
- **WHEN** a client clears the override
- **THEN** its effective sport is the mapped sport again and it is not reported as overridden

#### Scenario: Unknown sport rejected
- **WHEN** a client sets a sport key not in the catalog
- **THEN** the service answers with a validation error and the activity is unchanged

#### Scenario: Change sport on screen
- **WHEN** the user picks Orienteering in edit mode on a run's detail
- **THEN** the detail shows Orienteering without a reload, and edit mode offers "Reset to Run" in the row of the picker

### Requirement: Training load in the activity API
The activity list and detail API SHALL include each activity's training load and method (see training-load).

#### Scenario: Load in the list
- **WHEN** a stored run has source load 42 from heart rate
- **THEN** its list entry holds load 42 and method `hr`

#### Scenario: Load in the detail
- **WHEN** a client requests a 60-minute strength session without source load and with user RPE 7
- **THEN** the response holds load 70 and method `rpe`

### Requirement: Training load on the activity screens
The list and the detail screen SHALL show each activity's load with a short method label (Power, Pace, HR, Source, RPE); on the detail it SHALL be the summary value "Load". Method `none` SHALL show no load.

#### Scenario: Load shown in the list
- **WHEN** the list shows a run with load 42 from heart rate
- **THEN** its entry shows "42" with the label "HR"

#### Scenario: Load among the summary values
- **WHEN** the detail of a run with load 64 from heart rate is shown
- **THEN** the summary shows "Load" with "64 HR" below it, and no load under the title

#### Scenario: Feedback changes the shown load
- **WHEN** the user saves RPE 9 on a 60-minute strength session without source load
- **THEN** the detail shows load 90 labeled "RPE" without a reload

#### Scenario: No load shown
- **WHEN** an activity has method `none`
- **THEN** neither its list entry nor its detail shows a load

### Requirement: Date and device line
The detail header SHALL show date and device on one line separated by a dot, or on two lines without the dot when they do not fit.

#### Scenario: Date and device on one line
- **WHEN** the detail of a run recorded on a Forerunner 965 is shown on desktop
- **THEN** the date, a dot and the device are on one line

#### Scenario: Date and device on two lines
- **WHEN** the header is too narrow for both on one line
- **THEN** the device is on its own line below the date and no dot is shown

### Requirement: Filter activities by name and date
The list API SHALL accept an optional name text (case-insensitive substring) and an optional from/to local start date range, both ends included, combinable with each other and the sport filter. A from date after the to date SHALL be a validation error.

#### Scenario: Name search ignores case
- **WHEN** a client searches "tempo" while "Tempo Run" and "Easy Run" are stored
- **THEN** only "Tempo Run" is returned

#### Scenario: Date range includes both ends
- **WHEN** a client filters from 2026-12-01 to 2026-12-07
- **THEN** activities on 2026-12-01 and 2026-12-07 are returned, one on 2026-12-08 is not

#### Scenario: Filters combine
- **WHEN** a client filters by the `run` family, "tempo" and December 2026
- **THEN** only December runs whose name contains "tempo" are returned

#### Scenario: Reversed range
- **WHEN** the from date is after the to date
- **THEN** the service answers with a validation error

### Requirement: Track thumbnail in the list
Each list entry SHALL carry a GPS track thumbnail of at most 64 points scaled into a fixed box keeping the aspect ratio, or none without a GPS track or downloaded streams.

#### Scenario: Thumbnail of a GPS run
- **WHEN** a stored run has a GPS track of 3600 points
- **THEN** its entry holds a thumbnail of at most 64 points inside the box

#### Scenario: No thumbnail indoors
- **WHEN** a stored indoor ride has no position channel
- **THEN** its entry holds no thumbnail

### Requirement: Activity tiles
Each activity SHALL be a tile linking to its detail with a sport family marker, sport icon, name, local date, distance, moving time, load, and RPE and feel when set, a small activity profile and, with GPS, the track thumbnail as a line in the family color without a map, placed as on the Last activity card (dashboard / Activity card layout). Missing values SHALL be omitted.

#### Scenario: Tile of a run
- **WHEN** the list shows "Morning Run" of 20 December 2026, 10.2 km, 52 min, load 64 from HR, with a GPS track
- **THEN** its tile shows a run-colored marker and icon, "Morning Run", the date, 10.2 km, 52 min, 64 HR, its profile and its track line

#### Scenario: Tile without track
- **WHEN** the list shows an indoor ride without GPS
- **THEN** its tile shows its profile and no thumbnail

#### Scenario: Tile with feedback
- **WHEN** the list shows a run with RPE 7 and feel 4
- **THEN** its tile also shows "7/10" and the face of feel 4

### Requirement: Sport filter picker
The sport filter SHALL be a single-choice picker with "All sports" and the catalog sports grouped under their family, each with icon and family color. Picking a family header SHALL filter by the family; picking a sport by that sport.

#### Scenario: Pick a sport
- **WHEN** the user picks Gravel ride
- **THEN** only gravel rides are listed and the picker shows Gravel ride

#### Scenario: Pick a family
- **WHEN** the user picks the Ride family header
- **THEN** all ride-family activities are listed and the picker shows the Ride family

#### Scenario: Back to all
- **WHEN** the user picks "All sports"
- **THEN** the sport filter is cleared

#### Scenario: Popup stays in the viewport
- **WHEN** the user opens a sport or date-range picker near the bottom or right edge
- **THEN** on a desktop its popup opens upward, scrolls or aligns right to stay inside the viewport and is at least as wide as its trigger, and on a phone it is a bottom sheet

#### Scenario: Last sport on a phone
- **WHEN** the user opens the sport picker of the filter or of an activity's edit mode on a 402 px viewport and scrolls to its end
- **THEN** the last sport is above the navigation and can be picked

### Requirement: Date range and name filters on screen
The Activities screen SHALL offer a date-range picker (start and end day on a month calendar, clearable) and a name field that filters as the user types. The date-range and sport pickers SHALL always share one row, both with left-aligned text. When the filter bar wraps to two rows, the search field SHALL be exactly as wide as the pickers row, at any viewport or sidebar state.

#### Scenario: Pick a date range
- **WHEN** the user picks 1 and then 7 December 2026
- **THEN** only activities from those days, both included, are listed

#### Scenario: Clear the range
- **WHEN** the user clears the date range
- **THEN** the list is no longer limited by date

#### Scenario: Search by name
- **WHEN** the user types "tempo"
- **THEN** only activities whose name contains "tempo", ignoring case, are listed

#### Scenario: Filter bar on a phone
- **WHEN** the user opens Activities on a 360 px viewport
- **THEN** the search field fills the first row and both pickers share the second, with left-aligned text

### Requirement: Filters kept in the URL
The active filters SHALL be kept in the Activities URL, so a reload or opening the URL shows the same filtered list.

#### Scenario: Reload keeps filters
- **WHEN** the user reloads after filtering by the Run family and "tempo"
- **THEN** the same filters and list are shown

### Requirement: Edit mode on the detail screen
The detail screen SHALL show name, sport, RPE, feel and comment read-only. An edit button (pencil icon and "Edit") on the right of the header SHALL open edit mode in the shared dialog, a sheet from the bottom edge on a phone, with the name field, the sport picker (always fully visible), the feedback inputs, Save, Cancel and Delete. Cancel SHALL discard unsaved input and Save SHALL store it; both leave edit mode.

#### Scenario: Read-only by default
- **WHEN** the user opens an activity's detail
- **THEN** no input and no delete action are shown, and the header has an edit button

#### Scenario: Enter edit mode
- **WHEN** the user clicks the edit button
- **THEN** the name field prefilled with the name, the sport picker, RPE, feel and comment inputs, Save, Cancel and Delete are shown

#### Scenario: Cancel discards input
- **WHEN** the user changes the RPE in edit mode and clicks Cancel
- **THEN** edit mode closes and the previous RPE is shown

#### Scenario: Sheet on a phone
- **WHEN** edit mode is opened on a 402 px viewport
- **THEN** it is a sheet at the bottom of the screen, with RPE and feel each in one row and Delete, Cancel and Save equally high

### Requirement: Hide an activity
The service SHALL let a client hide or unhide an activity. A hidden activity SHALL be left out of the list, the detail, the Dashboard and training load, and SHALL stay hidden when re-imported.

#### Scenario: Hide through the API
- **WHEN** a client hides an activity
- **THEN** it is no longer listed and its detail answers 404

#### Scenario: Unhide through the API
- **WHEN** a client unhides it
- **THEN** it is listed again with feedback and sport override unchanged

#### Scenario: Hidden survives sync
- **WHEN** a hidden activity is renamed in intervals.icu and the next poll replaces it
- **THEN** it stays hidden

### Requirement: Delete on the detail screen
Edit mode SHALL offer Delete; after confirmation the activity SHALL be hidden and the app SHALL return to the Activities screen.

#### Scenario: Delete after confirming
- **WHEN** the user clicks Delete and confirms
- **THEN** the activity is hidden and Activities is shown without it

#### Scenario: Delete not confirmed
- **WHEN** the user declines the confirmation
- **THEN** the activity is unchanged and edit mode stays open

### Requirement: Rename an activity
The service SHALL let a client set or clear (empty name) an activity's name override. The list, detail, name filter and every other place reporting the name SHALL use the override when set, else the source name. Edit mode SHALL offer the name as a text field.

#### Scenario: Rename through the API
- **WHEN** a client renames "Morning Run" to "Tempo 3x10"
- **THEN** the list and the detail report "Tempo 3x10"

#### Scenario: Clear the name override
- **WHEN** a client sets an empty name on an activity renamed to "Tempo 3x10" whose source name is "Morning Run"
- **THEN** the list and the detail report "Morning Run"

#### Scenario: Name filter uses the new name
- **WHEN** a client searches "tempo" after "Morning Run" was renamed to "Tempo 3x10"
- **THEN** it is returned, and a search for "morning" does not return it

#### Scenario: Rename on screen
- **WHEN** the user changes the name to "Tempo 3x10" in edit mode and saves
- **THEN** the header shows "Tempo 3x10" without a reload

### Requirement: Filter results replace the list
When a filter changes (name, date range or sport), the Activities screen SHALL keep showing the current list until the first page of new results arrives and then replace it in one step, without placeholders or an empty list in between. The first load of the screen still shows placeholders.

#### Scenario: Typing a search
- **WHEN** the list shows 20 activities and the user types "tempo"
- **THEN** the 20 tiles stay shown until the results arrive, then only the matching tiles are shown, with no placeholder tiles in between

#### Scenario: Filter with no results
- **WHEN** the new filter matches no activity
- **THEN** the current list stays until the response arrives and is then replaced by the empty message

### Requirement: Detail shown with its map
The detail screen SHALL keep its loading placeholders until everything it will show is ready (sport, detail, recording, charts and, with a GPS track, the map), then show it all at once. It SHALL change from placeholders to content only once. An activity without a track SHALL NOT wait for a map. A failed load or a map not ready within 5 s SHALL NOT keep the detail hidden.

#### Scenario: Detail waits for the map
- **WHEN** a GPS run's detail and streams have arrived and the map is not ready yet
- **THEN** the detail placeholders are still shown and no header or summary value is visible

#### Scenario: Everything at once
- **WHEN** the map then reports ready
- **THEN** the header, summary, map, charts, zones and laps are shown in the same update

#### Scenario: No track, no wait
- **WHEN** the detail, recording and charts of an indoor ride without position are ready
- **THEN** the page is shown without waiting for a map

#### Scenario: Charts not ready yet
- **WHEN** the map is ready and the charts are not
- **THEN** only the placeholders are shown

#### Scenario: Map fails
- **WHEN** the map module fails to load for a GPS run
- **THEN** the detail is shown without the map

#### Scenario: Map slow to load
- **WHEN** the map of a GPS run is not ready 5 s after the streams arrived
- **THEN** the detail is shown with the map still loading in its slot

#### Scenario: Map cannot start
- **WHEN** the browser cannot start the map of a GPS run, for example without WebGL
- **THEN** the detail is shown with everything but the map

### Requirement: Track coloring
The map SHALL offer, in its top right corner, a picker for the track color: Default (the sport color), Pace for the run family or Speed otherwise, and Heart rate, each only when recorded. A metric SHALL run from green for low to red for high, with fast as high, limited to the usual range of the activity. The lowest and highest color values SHALL be shown.

#### Scenario: Color by pace
- **WHEN** the user picks Pace on a run
- **THEN** the fastest parts of the track are red, the slowest green, and both paces are shown

#### Scenario: Color by heart rate
- **WHEN** the user picks Heart rate
- **THEN** the parts with the highest heart rate are red

#### Scenario: A stop does not flatten the colors
- **WHEN** a run at 5:00 per km has a one-minute stop
- **THEN** the running parts still differ in color

#### Scenario: No heart rate
- **WHEN** the recording has no heart rate
- **THEN** the picker does not offer it

#### Scenario: Next activity
- **WHEN** the user opens another activity
- **THEN** its track has the default color

### Requirement: Track draws itself
When an activity is shown, its track SHALL be drawn from start to finish in under 1.5 s, once. Under reduced motion it SHALL be complete at once.

#### Scenario: Open an activity
- **WHEN** an activity with GPS is shown
- **THEN** the track grows from its start to its finish

#### Scenario: Change the color
- **WHEN** the user picks another track color
- **THEN** the track is recolored without being drawn again

#### Scenario: Reduced motion
- **WHEN** the user prefers reduced motion
- **THEN** the whole track is shown at once

### Requirement: Quiet map credit
The map SHALL credit "© OpenMapTiles © OpenStreetMap" with links in one tiny muted line, still legible, in its bottom right corner, without a box or shadow. After 5 seconds, or at once when the user moves the map, it SHALL collapse to a small muted "i" button that shows it again.

#### Scenario: Credit shown
- **WHEN** a map is shown
- **THEN** OpenMapTiles and OpenStreetMap are credited in tiny muted text without a bright box

#### Scenario: Credit collapses
- **WHEN** 5 seconds pass or the user moves the map
- **THEN** only a small "i" button with an accessible name is left, and pressing it shows the credit again

### Requirement: Activity summary hierarchy
The detail screen SHALL show distance, moving time and pace or speed as main figures and the other summary values smaller below them.

#### Scenario: Run summary
- **WHEN** a run of 12.1 km is shown
- **THEN** distance, time and pace are larger than elevation, heart rate, power and load

#### Scenario: No distance
- **WHEN** a strength session is shown
- **THEN** moving time is the main figure and no empty place is left

### Requirement: Activity values stay whole
On the Last activity card and the activity tiles, time, distance, load, RPE and feel SHALL be one group of equally styled values in this order. The group SHALL wrap only between values, with no separator at the start or end of a line. The name SHALL have the full width left by the icon on a phone and be shortened only when it does not fit there. Tiles with the same values SHALL align with each other.

#### Scenario: All values on a phone
- **WHEN** a tile with time, distance, load, RPE and feel is shown on a 402 px viewport
- **THEN** no value is split over two lines or cut, and no line starts or ends with a separator

#### Scenario: Long name on a phone
- **WHEN** an activity is named "Warszawa Gravel Riding with friends"
- **THEN** its name uses the whole width of the tile beside the icon before it is shortened

#### Scenario: Desktop tile
- **WHEN** the same tile is shown on a 1512 px viewport
- **THEN** all values are on one line, with the profile and the track on the right

### Requirement: Planned workout picker
In edit mode the detail screen SHALL offer, when the activity's local day has planned workouts, a "Planned workout" picker with "Automatic", each workout of the day, and "None". Saving SHALL store the choice. Without planned workouts that day it SHALL NOT be shown.

#### Scenario: Pick a workout
- **WHEN** the user picks the second of two planned workouts and saves
- **THEN** the detail shows the plan match of that workout without a reload

#### Scenario: Current choice shown
- **WHEN** edit mode is opened for an activity set to fulfil none
- **THEN** the picker shows "None"

#### Scenario: Day without a plan
- **WHEN** the activity's day has no planned workout
- **THEN** edit mode has no planned workout picker

### Requirement: Livelox link of an activity
The service SHALL store at most one Livelox link per activity as user data, never changed by sync, and return it with the activity. It SHALL accept only `https` addresses on `livelox.com` or `www.livelox.com` of at most 500 characters.

#### Scenario: Store and clear
- **WHEN** a client stores a link and later an empty one
- **THEN** the activity holds the link, and then none

#### Scenario: Another address
- **WHEN** a client stores an address on another site or with another scheme
- **THEN** the service answers with a validation error and keeps the former link

### Requirement: Livelox link on the detail screen
For an orienteering activity with a link the header SHALL show a "Livelox" tag that opens it in a new tab, and edit mode SHALL have a field for the link. Other sports SHALL have neither.

#### Scenario: Open the link
- **WHEN** the detail of an orienteering run with a link is shown
- **THEN** its header has a "Livelox" tag with that address, opened in a new tab

#### Scenario: Enter a link
- **WHEN** the user pastes a link in edit mode and saves
- **THEN** the tag is shown, and after clearing the field and saving it is gone

#### Scenario: Other sports
- **WHEN** edit mode is open for a run and the user picks Orienteering
- **THEN** the field appears only then

### Requirement: Planned workout on the detail screen
The header of the activity detail SHALL show under the name the name of the planned workout the activity fulfils, also when the workout has no steps to compare with.

#### Scenario: Fulfilled workout
- **WHEN** the detail of a run fulfilling "10x300 m" is shown
- **THEN** "10x300 m" is under the run's own name

#### Scenario: Unplanned activity
- **WHEN** the activity fulfils no workout
- **THEN** nothing is shown there
