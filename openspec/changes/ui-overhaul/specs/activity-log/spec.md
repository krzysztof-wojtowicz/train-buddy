# Spec Delta

## MODIFIED Requirements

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
