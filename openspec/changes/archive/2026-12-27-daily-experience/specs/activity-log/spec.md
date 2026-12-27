# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
