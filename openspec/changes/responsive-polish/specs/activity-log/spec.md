# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
