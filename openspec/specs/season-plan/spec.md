# season-plan Specification

## Purpose
High-level season planning on the Planner: races, trips and other events, and a focus and target time per week, shown on the Planner's week list (events as ribbons on the weeks, the week plan in each week's header), and a summary of where the season stands.

## Requirements

### Requirement: Season events
The service SHALL store season events with a type (`race`, `trip`, `camp`, `illness`, `other`), a name of 1-120 characters, an inclusive local date range of at most 366 days, a note of at most 500 characters, and for races a priority `A`, `B` or `C`. Events MAY overlap and MAY lie in the past. They are user data, never changed by sync.

#### Scenario: Create a race
- **WHEN** a client creates a race "Mazury Cup" from 2027-06-25 to 2027-06-27 with priority A
- **THEN** the response holds a new ID and those values

#### Scenario: Priority only for races
- **WHEN** a client creates a race without priority, or a trip with priority B
- **THEN** the service answers with a validation error and nothing is stored

#### Scenario: Invalid range rejected
- **WHEN** a client sends an end date before the start date, a range over 366 days or an empty name
- **THEN** the service answers with a validation error and nothing is stored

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

### Requirement: Plan completion
Plan completion SHALL be the done load divided by the planned load, summed over the last 4 completed weeks that had a planned load above zero, as a whole percentage. Without such weeks there SHALL be no completion.

#### Scenario: Completion of four weeks
- **WHEN** the last 4 weeks planned 400, 0, 380 and 420 and did 360, 150, 390 and 330
- **THEN** completion is 90%

#### Scenario: Nothing planned
- **WHEN** none of the last 4 weeks had a planned load
- **THEN** no completion is shown
