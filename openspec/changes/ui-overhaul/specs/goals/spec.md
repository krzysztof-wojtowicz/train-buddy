# Spec Delta

## ADDED Requirements

### Requirement: Race goals
A goal of type `race` SHALL have an optional target finish time in seconds and no family, start value, current value or progress. Its row SHALL show the target time as h:mm:ss, when set, and in place of the progress bar the time left to its deadline.

#### Scenario: Race with a finish time
- **WHEN** a client creates a `race` goal "City Half" with target 6300 s and deadline 2027-05-16
- **THEN** it is stored without a start value, and its row shows "1:45:00" and no progress bar

#### Scenario: Race without a finish time
- **WHEN** a client creates a `race` goal without a target
- **THEN** it is stored

#### Scenario: Race countdown
- **WHEN** a race goal is due in 12 weeks
- **THEN** its row shows "12 weeks left" in place of the bar

#### Scenario: Race with a family
- **WHEN** a client sends a `race` goal with a family
- **THEN** the service answers with a validation error

### Requirement: Equal goal rows
Goals SHALL be listed one below another, and every goal row SHALL have the same height whatever its type, name length, status or missing values. A name or detail that does not fit SHALL be cut with an ellipsis on one line, with the full name as a tooltip.

#### Scenario: Mixed goals
- **WHEN** the card shows an FTP goal with a bar, an `other` goal without target or deadline, and a race goal
- **THEN** the three rows have the same height

#### Scenario: Long name
- **WHEN** a goal has a name of 120 characters
- **THEN** its row has the same height as the others and the name ends with an ellipsis

### Requirement: Event sets the deadline
Picking a linked event in the goal dialog SHALL set the deadline to the start date of that event. The deadline SHALL stay editable afterwards, and picking "No event" SHALL keep it. For a race goal whose name the user has not edited, the name SHALL follow the picked event.

#### Scenario: Pick an event
- **WHEN** the user picks a race from 16 to 17 May 2027 as linked event
- **THEN** the deadline becomes 16 May 2027

#### Scenario: Change the deadline afterwards
- **WHEN** the user then sets the deadline to 10 May 2027 and saves
- **THEN** the goal has that event and the deadline 10 May 2027

#### Scenario: Remove the event
- **WHEN** the user picks "No event"
- **THEN** the deadline is unchanged

#### Scenario: Race named after its event
- **WHEN** the user picks type Race and the event "City Half" without typing a name
- **THEN** the name is "City Half"

## MODIFIED Requirements

### Requirement: Goal records
The service SHALL store goals with a type (`ftp`, `threshold_pace`, `fitness`, `weekly_time`, `race`, `other`), a name of 1-120 characters, a status (`active`, `achieved`, `dropped`), an optional deadline and an optional linked season event. Every type but `race` and `other` SHALL need a target above zero; for `race` it is optional, and `other` SHALL have none. `threshold_pace` SHALL name the family run or swim, other types none.

#### Scenario: Create an FTP goal
- **WHEN** a client creates an `ftp` goal "FTP 280" with target 280 W and deadline 2027-06-01
- **THEN** the response holds a new ID, those values and the status `active`

#### Scenario: Goal without a number
- **WHEN** a client creates an `other` goal "Mobility twice a week" without a target
- **THEN** it is stored

#### Scenario: Invalid goal rejected
- **WHEN** a client sends an `ftp` goal without a target, an `other` goal with one, or a `threshold_pace` goal without a family
- **THEN** the service answers with a validation error and nothing is stored

### Requirement: Goals card
The Dashboard SHALL show a Goals card with an "Add goal" button and a row per active goal: name, deadline with the time left, linked event, current and target value with units, and a progress bar with a text equivalent. A goal without progress SHALL show no bar but keep its space.

#### Scenario: Goal with progress
- **WHEN** an FTP goal from 255 to 280 W is at 265 W and due in 12 weeks
- **THEN** its row shows "265 / 280 W", the date with "12 weeks left" and a bar at 40%

#### Scenario: Pace goal
- **WHEN** a run threshold pace goal targets 4.35 m/s
- **THEN** its target reads "3:50 /km"

#### Scenario: Deadline passed
- **WHEN** an active goal's deadline was yesterday
- **THEN** its row says "Overdue"

#### Scenario: No goals
- **WHEN** there are no goals
- **THEN** the card says "No goals yet" and still offers "Add goal"

#### Scenario: Goals unavailable
- **WHEN** the goals request fails
- **THEN** the card shows "Could not load goals" and the rest of the Dashboard works

### Requirement: Goal dialog
"Add goal" and each goal row SHALL open the shared dialog. It SHALL ask only for the fields of the chosen type, show that type's unit inside the target field, and show the current value at the target. Type and target SHALL share one row, and deadline and linked event another; below 480 px they SHALL stack. In editing, the type SHALL be fixed, the status changeable and deletion confirmed by a second press.

#### Scenario: Add an FTP goal
- **WHEN** the user picks FTP with a current FTP of 264 W, enters 280 and saves
- **THEN** the dialog has shown "Now 264 W", closes, and the card shows the goal

#### Scenario: Enter a pace
- **WHEN** the user enters 3:50 for a run threshold pace goal
- **THEN** the goal is stored with the speed of 3:50 per km

#### Scenario: Invalid pace
- **WHEN** the user enters "abc" as pace and saves
- **THEN** the dialog stays open with a message at the target and nothing is saved

#### Scenario: Delete a goal
- **WHEN** the user presses Delete and then "Confirm delete"
- **THEN** the goal is removed from the card

#### Scenario: Paired fields
- **WHEN** the dialog is open for an FTP goal on a 1280 px viewport
- **THEN** Type and Target are in one row, Deadline and Linked event in another, and "W" is inside the target field

#### Scenario: Enter a finish time
- **WHEN** the user picks Race, enters 1:45:00 and saves
- **THEN** the goal is stored with a target of 6300 s

#### Scenario: Invalid finish time
- **WHEN** the user enters "1:45" for a race and saves
- **THEN** the dialog stays open with "Enter a time as h:mm:ss" at the target and nothing is saved

#### Scenario: Race without target
- **WHEN** the user picks Race, enters a name only and saves
- **THEN** the goal is stored without a target
