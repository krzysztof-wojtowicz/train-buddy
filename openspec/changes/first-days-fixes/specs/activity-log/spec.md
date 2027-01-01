# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
