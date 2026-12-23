# season-plan Specification

## Purpose
High-level season planning on the Planner: races, trips and other events, a focus, target and note per week, a year calendar showing them with each past week's training, and a summary of where the season stands.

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
- **THEN** the season lists it with the new dates only

#### Scenario: Unknown event
- **WHEN** a client updates or deletes an unknown event ID
- **THEN** the service answers 404 with a JSON error

### Requirement: Week plans
The service SHALL store at most one plan per Monday-Sunday week with a focus of at most 60 characters, an optional target time in whole seconds above zero, and a note of at most 500 characters. Saving a plan with every field empty SHALL remove it. Plans of past weeks SHALL stay editable.

#### Scenario: Save a week plan
- **WHEN** a client saves for the week of 2027-06-21 focus "taper and race", target 21600 s and note "easy legs"
- **THEN** the season lists those values for that week

#### Scenario: Clear a week plan
- **WHEN** a client saves empty focus, no target and empty note for a week that has a plan
- **THEN** that week has no plan

#### Scenario: Not a Monday
- **WHEN** a client saves a plan for 2027-06-22
- **THEN** the service answers with a validation error

### Requirement: Season year API
For an ISO week-year and the client's current date, the service SHALL return every ISO week of that year (52 or 53, each with its Monday and number). Each week carries its plan and its planned load (effective loads of its workouts). Weeks up to the current one also carry their done time, distance and load as in training-load weekly totals, and the CTL of their last day up to today. The response SHALL also list every event overlapping the year.

#### Scenario: 53-week year
- **WHEN** a client requests the season 2026
- **THEN** it lists 53 weeks, week 1 starting 2025-12-29 and week 53 starting 2026-12-28

#### Scenario: Year starting on 4 January
- **WHEN** a client requests the season 2027
- **THEN** it lists 52 weeks, week 1 starting 2027-01-04

#### Scenario: Done values only up to now
- **WHEN** a client requests the season 2026 with current date 2026-12-23
- **THEN** week 52 has done values up to that day with CTL of 2026-12-23, and week 53 has none

#### Scenario: Event across the year boundary
- **WHEN** a camp runs from 2026-12-30 to 2027-01-06
- **THEN** it is listed in both the 2026 and the 2027 seasons

### Requirement: Year calendar
Below the week view, the Planner SHALL show the season of one ISO year, initially the current one, with previous and next year controls and the year in the URL. Each week SHALL be a row with week number, focus, the seven day cells with day number, done time, load and CTL (past and current weeks), target time and note. The current week and today SHALL be marked.

#### Scenario: Opens on the current year
- **WHEN** the user opens the Planner on 2026-12-23
- **THEN** the calendar shows 2026 with 53 rows, and week 52 and the cell of 23 Dec are marked

#### Scenario: Change the year
- **WHEN** the user presses next year
- **THEN** the calendar shows 2027, the URL names the year and the week view is unchanged

#### Scenario: Past week stats
- **WHEN** week 50 had 9 h 10 min, load 410 and CTL 52.4 at its end
- **THEN** its row shows 9 h 10 min, 410 and 52

### Requirement: Event colors in the calendar
A day cell covered by an event SHALL be filled in its event color: race A, B and C each in its own shade, and trip, camp, illness and other in their own colors. With overlapping events the cell SHALL use the first of race (highest priority), illness, camp, trip, other. The row's note column SHALL list the names of events starting in that week after the week note.

#### Scenario: Race over a trip
- **WHEN** a trip covers 2027-06-21..2027-06-27 and a B race covers 2027-06-26..2027-06-27
- **THEN** 21 to 25 June show the trip color, 26 and 27 June the race B color, and the row lists "Trip name, Race name"

#### Scenario: Two races on one day
- **WHEN** a C race and an A race share 2027-09-12
- **THEN** that cell shows the race A color

### Requirement: Editing events in the calendar
Clicking an empty day cell, or dragging across day cells, SHALL open the event dialog with that date range. Clicking a colored cell SHALL open its top event for editing. The dialog SHALL hold type, name, the shared date-range picker, priority (races only) and note, and Delete after a confirming press.

#### Scenario: Create by dragging
- **WHEN** the user drags from 2027-08-02 to 2027-08-08 and saves a trip "Bieszczady"
- **THEN** those seven cells show the trip color without a page reload

#### Scenario: Create on one day
- **WHEN** the user clicks 2027-09-05, picks race, priority B and name "Dycha" and saves
- **THEN** that cell shows the race B color

#### Scenario: Edit and delete
- **WHEN** the user clicks a cell of "Bieszczady", presses Delete and confirms
- **THEN** its cells are no longer colored

### Requirement: Editing week plans in the calendar
Clicking a week's focus, target or note cell SHALL turn it into a field. Enter or leaving the field SHALL save it, and Escape SHALL cancel. Target time SHALL be entered in hours with decimals. Clicking the week number SHALL show that week in the week view and scroll it into sight.

#### Scenario: Edit the focus
- **WHEN** the user clicks week 23's focus, types "base" and presses Enter
- **THEN** the row shows "base" and keeps it after a reload

#### Scenario: Cancel an edit
- **WHEN** the user changes a note and presses Escape
- **THEN** the old note is shown and nothing is saved

#### Scenario: Open a week
- **WHEN** the user clicks week number 26 of 2027
- **THEN** the week view shows 2027-06-28 to 2027-07-04

### Requirement: Year calendar on a phone
Below 768 px each week row SHALL keep the week number and the seven day cells on one line, with focus, stats, target and note on a second line. The calendar SHALL be usable from 360 px without horizontal scrolling.

#### Scenario: Phone calendar
- **WHEN** the calendar is opened 390 px wide
- **THEN** each row shows the week number and seven day cells on one line, the rest below, and nothing scrolls horizontally

### Requirement: Season summary
Beside the calendar (above it below 1100 px) the Planner SHALL show:
- the next race with days to go, and the next A race when different;
- today's fitness and form with their change against 28 days earlier;
- this week's planned and done load;
- plan completion of the last 4 completed weeks;
- the events starting or ongoing in the next 28 days.

#### Scenario: Next races
- **WHEN** today is 2027-06-07, a C race is on 2027-06-12 and an A race on 2027-06-25
- **THEN** the summary shows the C race in 5 days and the A race in 18 days

#### Scenario: Race today
- **WHEN** a race starts today
- **THEN** it is shown as "Today"

#### Scenario: No races ahead
- **WHEN** no race ends today or later
- **THEN** the summary says no race is planned and links to adding one

#### Scenario: Fitness change
- **WHEN** today's CTL is 52.4 and TSB -6.1, and 28 days earlier CTL was 48.0 and TSB 2.3
- **THEN** the summary shows Fitness 52 (+4) and Form -6 (-8)

### Requirement: Plan completion
Plan completion SHALL be the done load divided by the planned load, summed over the last 4 completed weeks that had a planned load above zero, as a whole percentage. Without such weeks there SHALL be no completion.

#### Scenario: Completion of four weeks
- **WHEN** the last 4 weeks planned 400, 0, 380 and 420 and did 360, 150, 390 and 330
- **THEN** completion is 90%

#### Scenario: Nothing planned
- **WHEN** none of the last 4 weeks had a planned load
- **THEN** no completion is shown
