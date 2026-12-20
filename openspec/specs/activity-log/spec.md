# activity-log Specification

## Purpose

Lets the athlete browse the imported training record: a filterable list of activities and a detail view with summary values, a map of the track and stream charts, plus the read API behind them.

## Requirements

### Requirement: Activity list API
The service SHALL return stored activities newest first, in pages of a client-chosen size (default 50, at most 200), with each activity's ID, name, start time in UTC, local UTC offset, effective sport, distance, moving time, elevation gain, average heart rate and whether feedback was entered.

#### Scenario: Newest first in pages
- **WHEN** a client requests the first page of 2 activities while 3 are stored
- **THEN** the response holds the 2 activities with the latest start times, newest first, and indicates that more are available

#### Scenario: Next page
- **WHEN** the client requests the page that follows the first one
- **THEN** the response holds the remaining oldest activity and indicates that no more are available

#### Scenario: Page size too large
- **WHEN** a client requests a page size above 200
- **THEN** the service answers with a validation error

### Requirement: Filter activities by sport
The activity list API SHALL accept a sport key and then return only activities whose effective sport (after any per-activity override) is that sport.

#### Scenario: Filter by sport
- **WHEN** a client requests the list filtered to `ride` while rides and runs are stored
- **THEN** only the rides are returned

#### Scenario: Filter respects overrides
- **WHEN** a `Run` activity has its sport overridden to `orienteering` and a client filters by `orienteering`
- **THEN** that activity is returned, and it is not returned when filtering by `run`

#### Scenario: Unknown sport in filter
- **WHEN** a client filters by a sport key that is not in the catalog
- **THEN** the service answers with a validation error

### Requirement: Activity detail API
The service SHALL return one activity by ID with all summary values, its effective sport, the sport its type maps to, whether the sport is overridden, its detail state, whether streams are available, and its feedback.

#### Scenario: Activity found
- **WHEN** a client requests an existing activity
- **THEN** the response holds its summary values, sport information, detail state and feedback

#### Scenario: Activity not found
- **WHEN** a client requests an activity ID that is not stored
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
The Activities screen SHALL list activities newest first with date and time in the activity's local time, name, sport, distance and duration, load further activities when the user reaches the end, offer a sport filter, and mark activities that have no feedback.

#### Scenario: Browse the list
- **WHEN** the user opens Activities with stored activities
- **THEN** the newest activities are listed with their local date and time, name, sport, distance and duration

#### Scenario: Load more
- **WHEN** the user scrolls to the end of the list and more activities exist
- **THEN** the next activities are appended without a page reload

#### Scenario: Filter on screen
- **WHEN** the user picks a sport in the filter
- **THEN** the list shows only activities of that sport

#### Scenario: Missing feedback marked
- **WHEN** an activity has no feedback entered
- **THEN** its list entry carries a "no feedback" marker

#### Scenario: No activities
- **WHEN** the user opens Activities while none are stored
- **THEN** the screen says there are no activities yet and points to Settings for the sync status

### Requirement: Activity detail screen
Selecting an activity SHALL open its detail screen at its own URL, showing name, sport, local start time and the available summary values in metric units, with pace (min/km) for running sports and speed (km/h) for others.

#### Scenario: Open detail
- **WHEN** the user selects an activity in the list
- **THEN** the URL changes to that activity's detail route and its summary is shown

#### Scenario: Pace for running sports
- **WHEN** the detail of an activity whose sport belongs to the run family is shown
- **THEN** its average speed is displayed as pace in min/km

#### Scenario: Deep link to detail
- **WHEN** the user reloads the browser on an activity's detail route
- **THEN** the same activity detail is shown again

### Requirement: Map of the track
The detail screen SHALL show a map with the activity's GPS track when the streams contain a position channel, and no map otherwise.

#### Scenario: Activity with GPS
- **WHEN** the detail of an activity with a position channel is shown
- **THEN** a map displays the full track, fitted to the visible area

#### Scenario: Activity without GPS
- **WHEN** the detail of an indoor activity without a position channel is shown
- **THEN** no map is displayed and the rest of the detail is shown normally

### Requirement: Stream charts synchronized with the map
The detail screen SHALL chart the available heart rate, power, speed or pace, altitude and cadence channels over recorded time, with paused periods (gaps in the recording longer than 10 s) cut out. Hovering or touching a point in a chart SHALL show the values at that moment in all charts and mark the corresponding position on the map.

#### Scenario: Charts of available channels
- **WHEN** the detail of a ride with heart rate and power but no cadence is shown
- **THEN** charts for heart rate and power are displayed and none for cadence

#### Scenario: Hover synchronizes map
- **WHEN** the user hovers over a point in time in a chart of an activity with GPS
- **THEN** all charts show their values at that time and the map marks the position recorded at that time

#### Scenario: Paused periods cut out
- **WHEN** the detail of an activity that was paused for 15 minutes mid-way is shown
- **THEN** the charts' time axis continues directly from before the pause to after it, without a 15-minute gap

#### Scenario: Details not downloaded yet
- **WHEN** the detail of an activity whose details are still pending is shown
- **THEN** the summary is displayed with a note that the recording is not downloaded yet, and no map or charts

### Requirement: Change the sport of one activity
The service SHALL let a client set or clear the sport override of one activity. The detail screen SHALL offer a sport selector that sets the override, shows when the sport is overridden, and can reset it to the mapped sport.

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
- **WHEN** the user picks Orienteering in the sport selector of a run's detail screen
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
The Activities list and the activity detail screen SHALL show each activity's load with a short method label (Power, Pace, HR, Source, RPE). An activity with method `none` SHALL show no load.

#### Scenario: Load shown in the list
- **WHEN** the list shows a run with load 42 from heart rate
- **THEN** its entry shows "42" with the label "HR"

#### Scenario: Feedback changes the shown load
- **WHEN** the user saves RPE 9 on the detail screen of a 60-minute strength session without a source load
- **THEN** the detail screen shows load 90 with the label "RPE" without a reload

#### Scenario: No load shown
- **WHEN** an activity has method `none`
- **THEN** neither the list entry nor the detail screen shows a load
