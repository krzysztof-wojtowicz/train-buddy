# calendar-feed Specification

## Purpose

Planned workouts as a read-only calendar subscription, so they show up in Apple Calendar and other calendar apps.

## Requirements

### Requirement: Calendar feed
The feed address SHALL return a valid iCalendar document with one all-day event per workout from 28 days before today onward, without skipped workouts. An event SHALL hold the sport, name, planned duration and load, the note and one line per step.

#### Scenario: Planned run
- **WHEN** a run "Tempo" of 60 min is planned for 2027-01-04
- **THEN** the feed has an all-day event on that date naming "Tempo" and 60 min, with its steps in the description

#### Scenario: Special characters
- **WHEN** a note holds commas, semicolons, line breaks and Polish letters
- **THEN** a calendar parser reads back the same note

#### Scenario: Skipped workout
- **WHEN** yesterday's workout was skipped
- **THEN** it is not in the feed

#### Scenario: Empty plan
- **WHEN** no workout is planned
- **THEN** the feed is a valid calendar without events

### Requirement: Stable calendar events
An event SHALL keep its identity as long as its workout exists, so that a change moves or updates the entry instead of adding one.

#### Scenario: Moved workout
- **WHEN** a workout moves from Tuesday to Thursday
- **THEN** the feed has it once, on Thursday, with the same identifier

#### Scenario: Deleted workout
- **WHEN** a workout is deleted
- **THEN** its event is gone from the feed

### Requirement: Calendar card
Settings SHALL show a card with the feed address on the current host, a subscribe link, a copy button and an action that replaces the address. It SHALL say that anyone with the address can read the planned workouts and that the calendar app decides how often it refreshes.

#### Scenario: Copy the address
- **WHEN** the user presses Copy
- **THEN** the full address is on the clipboard and the card confirms it

#### Scenario: Subscribe
- **WHEN** the user presses Subscribe on an iPhone
- **THEN** the calendar app offers to subscribe to the feed

#### Scenario: Address not loaded
- **WHEN** the address cannot be read from the server
- **THEN** the card says so and offers no address to copy

### Requirement: Calendar name
The feed SHALL name its calendar "runtime". The name SHALL NOT be part of the identity of an event.

#### Scenario: Subscribed calendar
- **WHEN** a calendar app subscribes to the feed
- **THEN** the feed offers the calendar name "runtime"

#### Scenario: Subscribed before the rename
- **WHEN** a calendar subscribed under the old product name refreshes
- **THEN** every workout keeps its event identifier, so none is duplicated

### Requirement: Secret feed address
The feed SHALL be served only at an address holding a random secret of at least 128 bits, created on first use and kept across restarts. It SHALL need no login, because calendar apps cannot sign in. Reading or replacing the address SHALL need the login.

#### Scenario: Calendar app without a login
- **WHEN** a calendar app requests the feed address under the public host without an Access token
- **THEN** it gets the feed

#### Scenario: Wrong address
- **WHEN** a request uses another secret, or the former address `/api/calendar.ics`
- **THEN** the answer is 404 and holds no workouts

#### Scenario: Restart
- **WHEN** the service restarts
- **THEN** the address is unchanged

#### Scenario: Read-only
- **WHEN** a request without a token uses the feed address with a method other than reading
- **THEN** it is refused

### Requirement: Replace the feed address
The user SHALL be able to replace the address in Settings after confirming that existing subscriptions stop working.

#### Scenario: Address leaked
- **WHEN** the user replaces the address and confirms
- **THEN** the card shows a new address, the new one serves the feed and the old one answers 404

#### Scenario: Not confirmed
- **WHEN** the user presses the action once and leaves without confirming
- **THEN** the address stays the same
