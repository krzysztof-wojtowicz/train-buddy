# activity-log Specification

## Purpose

Lets the athlete browse the imported training record: a filterable list of activities and a detail view with summary values, a map of the track and stream charts, plus the read API behind them.

## Requirements

### Requirement: Activity list API
The service SHALL return stored activities that are not hidden, newest first, in pages of a client-chosen size (default 50, at most 200), with each activity's ID, name, start time in UTC, local UTC offset, effective sport, distance, moving time, elevation gain, average heart rate and track thumbnail.

#### Scenario: Newest first in pages
- **WHEN** a client requests the first page of 2 activities while 3 are stored
- **THEN** the response holds the 2 activities with the latest start times, newest first, and indicates that more are available

#### Scenario: Next page
- **WHEN** the client requests the page that follows the first one
- **THEN** the response holds the remaining oldest activity and indicates that no more are available

#### Scenario: Page size too large
- **WHEN** a client requests a page size above 200
- **THEN** the service answers with a validation error

#### Scenario: Hidden activity not listed
- **WHEN** a client requests the list while one of 3 stored activities is hidden
- **THEN** the response holds only the 2 activities that are not hidden

### Requirement: Filter activities by sport
The activity list API SHALL accept either a sport key or a sport family and then return only activities whose effective sport (after any per-activity override) is that sport or belongs to that family. Giving both SHALL be a validation error.

#### Scenario: Filter by sport
- **WHEN** a client requests the list filtered to `ride` while rides and runs are stored
- **THEN** only the rides are returned

#### Scenario: Filter respects overrides
- **WHEN** a `Run` activity has its sport overridden to `orienteering` and a client filters by `orienteering`
- **THEN** that activity is returned, and it is not returned when filtering by `run`

#### Scenario: Unknown sport in filter
- **WHEN** a client filters by a sport key that is not in the catalog
- **THEN** the service answers with a validation error

#### Scenario: Filter by family
- **WHEN** a client filters by the `ride` family while a road ride, a gravel ride and a run are stored
- **THEN** the road ride and the gravel ride are returned and the run is not

#### Scenario: Unknown family in filter
- **WHEN** a client filters by a family no catalog sport belongs to
- **THEN** the service answers with a validation error

#### Scenario: Sport and family together
- **WHEN** a client gives both a sport and a family
- **THEN** the service answers with a validation error

### Requirement: Activity detail API
The service SHALL return one activity that is not hidden by ID with all summary values, its effective sport, the sport its type maps to, whether the sport is overridden, its recording device, its detail state, whether streams are available, and its feedback.

#### Scenario: Activity found
- **WHEN** a client requests an existing activity
- **THEN** the response holds its summary values, sport information, device, detail state and feedback

#### Scenario: Activity not found
- **WHEN** a client requests an activity ID that is not stored
- **THEN** the service answers 404 with a JSON error

#### Scenario: Hidden activity not found
- **WHEN** a client requests an activity the user hid
- **THEN** the service answers 404 with a JSON error

### Requirement: Activity streams API
The service SHALL return all stored channels of one activity at once, every channel with the same number of samples. Missing samples SHALL be returned as null. Channels the recording lacks SHALL be absent.

#### Scenario: Streams of a GPS ride
- **WHEN** a client requests the streams of a ride recorded with GPS, heart rate and power
- **THEN** the response contains time, latitude, longitude, altitude, distance, heart rate, power and speed channels of equal length

#### Scenario: Missing samples
- **WHEN** the stored heart rate channel has a gap
- **THEN** the samples inside the gap are returned as null

#### Scenario: Activity without streams
- **WHEN** a client requests the streams of an activity that has no recording or whose details are not yet downloaded
- **THEN** the service answers 404 with a JSON error

### Requirement: Activities screen
The Activities screen SHALL list activities newest first as tiles, load further activities when the user reaches the end, and offer filters by name, date range and sport.

#### Scenario: Browse the list
- **WHEN** the user opens Activities with stored activities
- **THEN** the newest activities are listed as tiles with their local date, name, sport icon, distance and duration

#### Scenario: Load more
- **WHEN** the user scrolls to the end of the list and more activities exist
- **THEN** the next activities are appended without a page reload

#### Scenario: Filter on screen
- **WHEN** the user picks a sport in the filter
- **THEN** the list shows only activities of that sport

#### Scenario: Missing feedback marked
- **WHEN** an activity has no feedback entered
- **THEN** its tile carries no "no feedback" marker and looks like any other tile

#### Scenario: No activities
- **WHEN** the user opens Activities while none are stored
- **THEN** the screen says there are no activities yet and points to Settings for the sync status

#### Scenario: No match
- **WHEN** the active filters match no activity
- **THEN** the screen says that no activity matches and offers to clear the filters

### Requirement: Activity detail screen
Selecting an activity SHALL open its detail screen at its own URL. Its header SHALL show the sport family marker and sport icon left of the name, and the local start date and time and the device above it. Below it the available summary values SHALL be shown in metric units, each as a small muted label above its value: distance, moving and elapsed time, speed (km/h) or pace (min/km) for running sports, elevation gain, average and maximum heart rate, average power and load.

#### Scenario: Open detail
- **WHEN** the user selects an activity in the list
- **THEN** the URL changes to that activity's detail route and its summary is shown

#### Scenario: Pace for running sports
- **WHEN** the detail of an activity whose sport belongs to the run family is shown
- **THEN** its average speed is displayed as pace in min/km

#### Scenario: Deep link to detail
- **WHEN** the user reloads the browser on an activity's detail route
- **THEN** the same activity detail is shown again

#### Scenario: Header of a run
- **WHEN** the detail of a run named "Morning Run" recorded on a Forerunner 965 is shown
- **THEN** the header shows a run-colored marker and the run icon left of "Morning Run", and above it the local date, a dot and the device name "Forerunner 965" without an icon

#### Scenario: Summary value with label above
- **WHEN** the detail of a run of 28.7 km is shown
- **THEN** the summary shows the muted label "Distance" with "28.7 km" below it

#### Scenario: Missing values omitted
- **WHEN** the detail of a strength session without distance and elevation is shown
- **THEN** no distance, speed, pace or elevation value is shown and the other values are

### Requirement: Map of the track
The detail screen SHALL show a map with the activity's GPS track when the streams contain a position channel, and no map otherwise. The track SHALL be drawn smoothed, as a thick line in the sport family color.

#### Scenario: Activity with GPS
- **WHEN** the detail of an activity with a position channel is shown
- **THEN** a map displays the full track, fitted to the visible area

#### Scenario: Activity without GPS
- **WHEN** the detail of an indoor activity without a position channel is shown
- **THEN** no map is displayed and the rest of the detail is shown normally

#### Scenario: Track in sport color
- **WHEN** the detail of a ride with GPS is shown
- **THEN** the track is drawn in the ride family color

### Requirement: Change the sport of one activity
The service SHALL let a client set or clear the sport override of one activity. In edit mode the detail screen SHALL offer a sport picker that sets the override, shows when the sport is overridden, and can reset it to the mapped sport.

#### Scenario: Set override through the API
- **WHEN** a client sets the sport of a `Run` activity to `orienteering`
- **THEN** the activity's effective sport is `orienteering` and it is reported as overridden

#### Scenario: Clear override through the API
- **WHEN** a client clears the sport override of an activity
- **THEN** its effective sport is again the sport its type maps to and it is not reported as overridden

#### Scenario: Unknown sport rejected
- **WHEN** a client sets the sport of an activity to a key that is not in the catalog
- **THEN** the service answers with a validation error and the activity is unchanged

#### Scenario: Change sport on screen
- **WHEN** the user picks Orienteering in the sport picker of a run's detail screen in edit mode
- **THEN** the detail shows Orienteering as an overridden sport without a page reload, and offers a reset to the mapped sport

### Requirement: Training load in the activity API
The activity list and detail API SHALL include each activity's training load and its method, as defined by the training-load capability.

#### Scenario: Load in the list
- **WHEN** a client requests the activity list and a stored run has source load 42 from heart rate
- **THEN** that run's entry holds load 42 and method `hr`

#### Scenario: Load in the detail
- **WHEN** a client requests a 60-minute strength session without a source load and with a user RPE of 7
- **THEN** the response holds load 70 and method `rpe`

### Requirement: Training load on the activity screens
The Activities list and the activity detail screen SHALL show each activity's load with a short method label (Power, Pace, HR, Source, RPE). On the detail screen the load SHALL be one of the summary values, labeled "Load". An activity with method `none` SHALL show no load.

#### Scenario: Load shown in the list
- **WHEN** the list shows a run with load 42 from heart rate
- **THEN** its entry shows "42" with the label "HR"

#### Scenario: Load among the summary values
- **WHEN** the detail of a run with load 64 from heart rate is shown
- **THEN** the summary shows the label "Load" with "64 HR" below it, and no load is shown under the title

#### Scenario: Feedback changes the shown load
- **WHEN** the user saves RPE 9 on the detail screen of a 60-minute strength session without a source load
- **THEN** the detail screen shows load 90 with the label "RPE" without a reload

#### Scenario: No load shown
- **WHEN** an activity has method `none`
- **THEN** neither the list entry nor the detail screen shows a load

### Requirement: Date and device line
The detail header SHALL show the date and the device on one line separated by a dot, or on two lines without the dot when they do not fit on one line.

#### Scenario: Date and device on one line
- **WHEN** the detail of a run recorded on a Forerunner 965 is shown on a desktop viewport
- **THEN** the date, a dot and the device are on one line

#### Scenario: Date and device on two lines
- **WHEN** the header is too narrow for the date and the device on one line
- **THEN** the device is shown on its own line below the date and no dot is shown

### Requirement: Filter activities by name and date
The activity list API SHALL accept a name text and a from and to date. It SHALL return only activities whose name contains the text, ignoring case, and whose local start date lies within the range, both ends included. Each filter SHALL be optional and they SHALL combine. A from date after the to date SHALL be a validation error.

#### Scenario: Name search ignores case
- **WHEN** a client searches for "tempo" while "Tempo Run" and "Easy Run" are stored
- **THEN** only "Tempo Run" is returned

#### Scenario: Date range includes both ends
- **WHEN** a client filters from 2026-12-01 to 2026-12-07 local time
- **THEN** activities starting on 2026-12-01 and 2026-12-07 are returned and one on 2026-12-08 is not

#### Scenario: Filters combine
- **WHEN** a client filters by the `run` family, the text "tempo" and December 2026
- **THEN** only December runs whose name contains "tempo" are returned

#### Scenario: Reversed range
- **WHEN** a client gives a from date after the to date
- **THEN** the service answers with a validation error

### Requirement: Track thumbnail in the list
Each activity list entry SHALL carry a thumbnail of its GPS track as a short list of at most 64 points scaled into a fixed box with the track's aspect ratio kept, or none when the activity has no GPS track or its streams are not downloaded yet.

#### Scenario: Thumbnail of a GPS run
- **WHEN** a client requests the list and a stored run has a GPS track of 3600 points
- **THEN** its entry holds a thumbnail of at most 64 points inside the box

#### Scenario: No thumbnail indoors
- **WHEN** a client requests the list and a stored indoor ride has no position channel
- **THEN** its entry holds no thumbnail

### Requirement: Activity tiles
Each activity SHALL be shown as a tile linking to its detail: a marker in the sport family color and the sport icon, the name, the local date, distance, moving time and load, and on the right the track thumbnail as a line in the sport family color without a map. Missing values SHALL be omitted.

#### Scenario: Tile of a run
- **WHEN** the list shows "Morning Run", a run on 20 December 2026 with 10.2 km, 52 min and load 64 from heart rate, with a GPS track
- **THEN** its tile shows a run-colored marker and run icon, "Morning Run", the date, 10.2 km, 52 min, 64 HR and the track line on its right

#### Scenario: Tile without track
- **WHEN** the list shows an indoor ride without GPS
- **THEN** its tile shows no thumbnail

### Requirement: Sport filter picker
The sport filter SHALL be a single-choice picker listing "All sports" and then the catalog sports grouped under their family, each with its icon and family color. Picking a family header SHALL filter by the whole family; picking a sport SHALL filter by that sport.

#### Scenario: Pick a sport
- **WHEN** the user picks Gravel ride in the sport filter
- **THEN** the list shows only gravel rides and the picker shows Gravel ride

#### Scenario: Pick a family
- **WHEN** the user picks the Ride family header
- **THEN** the list shows activities of every ride-family sport and the picker shows the Ride family

#### Scenario: Back to all
- **WHEN** the user picks "All sports"
- **THEN** the sport filter is cleared

#### Scenario: Popup stays in the viewport
- **WHEN** the user opens a sport or date-range picker near the bottom or the right edge of the screen
- **THEN** its popup opens upward, scrolls or aligns to the right edge so that it stays fully inside the viewport, and on every screen width it is exactly as wide as its trigger

### Requirement: Date range and name filters on screen
The Activities screen SHALL offer a date-range picker where the user picks a start and an end day on a month calendar and can clear the range, and a text field that filters by name as the user types. The date-range picker and the sport picker SHALL always stay together on one row, both with their text left-aligned. Whenever the filter bar wraps to two rows, the search field SHALL be exactly as wide as the pickers row, whatever the viewport or the sidebar.

#### Scenario: Pick a date range
- **WHEN** the user picks 1 December 2026 and then 7 December 2026 in the date-range picker
- **THEN** the list shows only activities from those days, both included

#### Scenario: Clear the range
- **WHEN** the user clears the date range
- **THEN** the list is no longer limited by date

#### Scenario: Search by name
- **WHEN** the user types "tempo" in the search field
- **THEN** the list shows only activities whose name contains "tempo", ignoring case

#### Scenario: Filter bar on a phone
- **WHEN** the user opens Activities on a 360 px wide viewport
- **THEN** the search field fills the first row and the date-range and sport pickers share the second row, both with left-aligned text

### Requirement: Filters kept in the URL
The active filters SHALL be kept in the Activities screen's URL, so reloading the page or opening the URL shows the same filtered list.

#### Scenario: Reload keeps filters
- **WHEN** the user reloads Activities after filtering by the Run family and the text "tempo"
- **THEN** the same filters are active and the same list is shown

### Requirement: Edit mode on the detail screen
The detail screen SHALL show name, sport, RPE, feel and comment read-only. An edit button on the right of the header, showing a pencil icon and "Edit", SHALL switch to edit mode, which offers the name field, the sport picker (always fully visible), the feedback inputs, Save and Cancel, and Delete. Cancel SHALL leave edit mode and discard unsaved input; Save SHALL store it and leave edit mode.

#### Scenario: Read-only by default
- **WHEN** the user opens an activity's detail
- **THEN** no input and no delete action is shown, and an edit button is shown in the header

#### Scenario: Enter edit mode
- **WHEN** the user clicks the edit button
- **THEN** the name field prefilled with the current name, the sport picker, RPE, feel and comment inputs, Save, Cancel and Delete are shown

#### Scenario: Cancel discards input
- **WHEN** the user changes the RPE in edit mode and clicks Cancel
- **THEN** edit mode closes and the previous RPE is shown

### Requirement: Hide an activity
The service SHALL let a client hide or unhide one activity. A hidden activity SHALL be left out of the activity list, the activity detail, the Dashboard and training load, and SHALL stay hidden when it is imported again from the source.

#### Scenario: Hide through the API
- **WHEN** a client hides an activity
- **THEN** it is no longer listed and its detail answers 404

#### Scenario: Unhide through the API
- **WHEN** a client unhides a hidden activity
- **THEN** it is listed again with its feedback and sport override unchanged

#### Scenario: Hidden survives sync
- **WHEN** a hidden activity is renamed in intervals.icu and the next poll replaces it
- **THEN** it stays hidden

### Requirement: Delete on the detail screen
In edit mode the detail screen SHALL offer Delete. After the user confirms, the activity SHALL be hidden and the app SHALL return to the Activities screen.

#### Scenario: Delete after confirming
- **WHEN** the user clicks Delete in edit mode and confirms
- **THEN** the activity is hidden and the Activities screen is shown without it

#### Scenario: Delete not confirmed
- **WHEN** the user clicks Delete and then declines the confirmation
- **THEN** the activity is unchanged and the detail screen stays in edit mode

### Requirement: Rename an activity
The service SHALL let a client set or clear a name override for one activity. An empty name SHALL clear it. The activity list, the activity detail, the name filter and every other place that reports an activity's name SHALL use the override when it is set and the source name otherwise. In edit mode the detail screen SHALL offer the name as a text field.

#### Scenario: Rename through the API
- **WHEN** a client sets the name of "Morning Run" to "Tempo 3x10"
- **THEN** the list and the detail report "Tempo 3x10"

#### Scenario: Clear the name override
- **WHEN** a client sets an empty name for an activity renamed to "Tempo 3x10" whose source name is "Morning Run"
- **THEN** the list and the detail report "Morning Run" again

#### Scenario: Name filter uses the new name
- **WHEN** a client searches for "tempo" after "Morning Run" was renamed to "Tempo 3x10"
- **THEN** that activity is returned, and a search for "morning" does not return it

#### Scenario: Rename on screen
- **WHEN** the user changes the name to "Tempo 3x10" in edit mode and clicks Save
- **THEN** the header shows "Tempo 3x10" without a page reload
