# Spec Delta

## MODIFIED Requirements

### Requirement: Activity list API
The service SHALL return non-hidden activities newest first, in pages of a client-chosen size (default 50, max 200), each with ID, name, UTC start time, local UTC offset, effective sport, distance, moving time, elevation gain, average heart rate, track thumbnail and profile (activity-segments / Activity profile).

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

### Requirement: Activity tiles
Each activity SHALL be a tile linking to its detail with a sport family marker, sport icon, name, local date, distance, moving time and load, and on the right a small activity profile followed by the track thumbnail as a line in the family color without a map. Missing values SHALL be omitted.

#### Scenario: Tile of a run
- **WHEN** the list shows "Morning Run" of 20 December 2026, 10.2 km, 52 min, load 64 from HR, with a GPS track
- **THEN** its tile shows a run-colored marker and icon, "Morning Run", the date, 10.2 km, 52 min, 64 HR and, on the right, its profile left of the track line

#### Scenario: Tile without track
- **WHEN** the list shows an indoor ride without GPS
- **THEN** its tile shows its profile on the right and no thumbnail
