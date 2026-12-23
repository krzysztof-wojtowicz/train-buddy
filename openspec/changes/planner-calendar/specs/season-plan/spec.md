# Spec Delta

## MODIFIED Requirements

### Requirement: Edit and delete events
A client SHALL be able to replace every field of an event and delete it, whatever its dates; unknown IDs SHALL get 404.

#### Scenario: Move a trip
- **WHEN** a client changes a trip from 2027-05-31..2027-06-13 to 2027-06-07..2027-06-20
- **THEN** the event list lists it with the new dates only

#### Scenario: Unknown event
- **WHEN** a client updates or deletes an unknown event ID
- **THEN** the service answers 404 with a JSON error

### Requirement: Week plans
The service SHALL store at most one plan per Monday-Sunday week with a focus of at most 60 characters, an optional target time in whole seconds above zero. A former note is no longer accepted or returned, though its column stays. Saving a plan with every field empty SHALL remove it. Plans of past weeks SHALL stay editable.

#### Scenario: Save a week plan
- **WHEN** a client saves for the week of 2027-06-21 focus "taper and race", and target 21600 s
- **THEN** the week view of 2027-06-21 carries those values

#### Scenario: Clear a week plan
- **WHEN** a client saves empty focus, and no target for a week that has a plan
- **THEN** that week has no plan

#### Scenario: Not a Monday
- **WHEN** a client saves a plan for 2027-06-22
- **THEN** the service answers with a validation error

### Requirement: Season summary
Above the week list the Planner SHALL show the season summary as one bar:
- the next race with days to go, and the next A race when different, with name and days to go visually apart;
- today's fitness and form with their change against 28 days earlier, as a signed number coloured by sign (positive success, negative danger, zero muted), without parentheses;
- plan completion of the last 4 completed weeks.
Below 1100 px the bar SHALL wrap onto further lines instead of scrolling sideways.

#### Scenario: Next races
- **WHEN** today is 2027-06-07, a C race is on 2027-06-12 and an A race on 2027-06-25
- **THEN** the summary shows the C race in 5 days and the A race in 18 days

#### Scenario: Race today
- **WHEN** a race starts today
- **THEN** it is shown as "Today"

#### Scenario: No races ahead
- **WHEN** no race ends today or later
- **THEN** the summary shows a "No race planned" widget without a link to add one

#### Scenario: Fitness change
- **WHEN** today's CTL is 52.4 and TSB -6.1, and 28 days earlier CTL was 48.0 and TSB 2.3
- **THEN** the summary shows Fitness 52 with a green +4 and Form -6 with a red -8

#### Scenario: Summary on a phone
- **WHEN** the Planner is opened 360 px wide
- **THEN** the summary bar wraps and nothing scrolls horizontally

## REMOVED Requirements

### Requirement: Season year API
**Reason**: Its only client, the year calendar, is removed. The week list loads weeks through the week range API.
**Migration**: Use `GET /api/plan/weeks?from=&count=&today=` (training-plan "Week range API" and "Week header data") with `GET /api/season/events?from=&to=`.

### Requirement: Year calendar
**Reason**: The Planner's scrolling week list replaces the year calendar.
**Migration**: See planner "Week list", "Compact weeks" and "Loading weeks".

### Requirement: Event colors in the calendar
**Reason**: Day cells are no longer filled with event colors. Events are shown as ribbons over the days.
**Migration**: See planner "Event ribbons", which keeps the same event colors.

### Requirement: Editing events in the calendar
**Reason**: The year calendar is removed.
**Migration**: See planner "Adding and editing events", which keeps the dialog's fields and the confirmed Delete.

### Requirement: Editing week plans in the calendar
**Reason**: The year calendar is removed.
**Migration**: See planner "Week plan in the week header".

### Requirement: Year calendar on a phone
**Reason**: The year calendar is removed.
**Migration**: See planner "Week list on a phone".
