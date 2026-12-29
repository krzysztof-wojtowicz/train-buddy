# goals Specification

## Purpose

The athlete's training goals with a target and a deadline, and the progress the app computes toward them, shown on the Dashboard.

## Requirements

### Requirement: Goal records
The service SHALL store goals with a type (`ftp`, `threshold_pace`, `fitness`, `weekly_time`, `race`, `other`), a name of 1-120 characters, a status (`active`, `achieved`, `dropped`), an optional deadline and an optional linked season event. Every type but `race` and `other` SHALL need a target above zero; for `race` it is optional, and `other` SHALL have none. `threshold_pace` SHALL be for the family run, other types name none.

#### Scenario: Create an FTP goal
- **WHEN** a client creates an `ftp` goal "FTP 280" with target 280 W and deadline 2027-06-01
- **THEN** the response holds a new ID, those values and the status `active`

#### Scenario: Goal without a number
- **WHEN** a client creates an `other` goal "Mobility twice a week" without a target
- **THEN** it is stored

#### Scenario: Invalid goal rejected
- **WHEN** a client sends an `ftp` goal without a target, an `other` goal with one, or a new `threshold_pace` goal for swim
- **THEN** the service answers with a validation error and nothing is stored

### Requirement: Edit and delete goals
A client SHALL be able to change a goal's name, target, deadline, linked event and status, and delete it. Type and family SHALL stay fixed. Unknown goal or event IDs SHALL be refused. Deleting a linked event SHALL keep the goal without the link.

#### Scenario: Mark as achieved
- **WHEN** a client sets a goal's status to `achieved`
- **THEN** it is listed as achieved

#### Scenario: Type is fixed
- **WHEN** a client changes an `ftp` goal's type to `fitness`
- **THEN** the service answers with a validation error and the goal is unchanged

#### Scenario: Linked event deleted
- **WHEN** the race linked to a goal is deleted
- **THEN** the goal remains, without a linked event

#### Scenario: Unknown goal
- **WHEN** a client updates or deletes an unknown goal ID
- **THEN** the service answers 404 with a JSON error

### Requirement: Current values
The current value SHALL be the ride FTP the app uses for `ftp`, the family's threshold pace for `threshold_pace`, today's CTL for `fitness`, and the average weekly moving time of the last 4 completed weeks for `weekly_time`. An unknown value SHALL be reported as missing.

#### Scenario: Weekly time
- **WHEN** the last 4 completed weeks had 6, 8, 0 and 6 hours
- **THEN** the current weekly time is 5 h

#### Scenario: Unknown FTP
- **WHEN** no FTP is known
- **THEN** the current value of an `ftp` goal is missing

### Requirement: Goal progress
The value at creation SHALL be kept as the start. Progress SHALL be the share of the way from start to target, as a whole percentage from 0 to 100. A goal whose start equals its target SHALL be at 100 while the current value reaches the target, else 0. Without a start or current value there SHALL be no progress. The app SHALL NOT change the status by itself.

#### Scenario: Part of the way
- **WHEN** a goal started at 255 W, targets 280 W and the FTP is 265 W
- **THEN** its progress is 40%

#### Scenario: Below the start
- **WHEN** that goal's FTP is 250 W
- **THEN** its progress is 0%

#### Scenario: Target reached
- **WHEN** that goal's FTP is 284 W
- **THEN** its progress is 100% and it stays `active`

### Requirement: Goal list
The goal list SHALL hold the active goals first, by deadline with undated ones last, then the finished ones, newest change first, together with the current value for every type.

#### Scenario: Order
- **WHEN** there are active goals due in June and in March, an undated active goal and an achieved goal
- **THEN** the order is March, June, undated, achieved

### Requirement: Goals card
The Dashboard SHALL show a Goals card with an "Add goal" button and a row per active goal: name, deadline with the time left, linked event, current and target value with units, and a progress bar with a text equivalent. A goal without progress SHALL show no bar.

#### Scenario: Goal with progress
- **WHEN** an FTP goal from 255 to 280 W is at 265 W and due in 12 weeks
- **THEN** its row shows 280 W with the current 265, the date with "12 weeks left" and a bar at 40%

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

### Requirement: Finished goals
Achieved and dropped goals SHALL be hidden behind a button as wide as the card, in the style of "Load earlier weeks" in the Planner, that names their number and reads "Show finished" or, while they are shown, "Hide finished", and SHALL be told apart by a text label as well as color.

#### Scenario: Show finished goals
- **WHEN** two goals are achieved and one dropped and the user presses "Show finished (3)"
- **THEN** the three are listed below the active ones, labelled "Achieved" or "Dropped"

#### Scenario: Hide finished goals
- **WHEN** three finished goals are shown
- **THEN** the button reads "Hide finished (3)", and pressing it hides them

### Requirement: Goal dialog
"Add goal" and each goal row SHALL open the shared dialog. It SHALL ask only for the fields of the chosen type, show that type's unit inside the target field, and show the current value at the target. Type and target SHALL share one row, and deadline and linked event another; below 480 px they SHALL stack. In editing, the type SHALL be fixed, the status changeable in three equal parts across the dialog, and deletion confirmed by a second press.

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

#### Scenario: Edit a goal
- **WHEN** the user opens a goal
- **THEN** the three choices have equal widths and together fill the dialog body

### Requirement: Goals refresh on return
When the user returns to the window, the Goals card SHALL load the current goals without showing placeholders again and without disturbing an open dialog.

#### Scenario: Goal added by Claude
- **WHEN** Claude saves a goal and the user returns to the Dashboard
- **THEN** the card shows it without a reload

### Requirement: Race goals
A goal of type `race` SHALL have an optional target finish time in seconds and no family, start value, current value or progress. Its row SHALL show the target time as h:mm:ss, when set, and the time left to its deadline next to the date.

#### Scenario: Race with a finish time
- **WHEN** a client creates a `race` goal "City Half" with target 6300 s and deadline 2027-05-16
- **THEN** it is stored without a start value, and its row shows "1:45:00" and no progress bar

#### Scenario: Race without a finish time
- **WHEN** a client creates a `race` goal without a target
- **THEN** it is stored

#### Scenario: Race countdown
- **WHEN** a race goal is due in 12 weeks
- **THEN** its row shows "12 weeks left" next to the date and no bar

#### Scenario: Race with a family
- **WHEN** a client sends a `race` goal with a family
- **THEN** the service answers with a validation error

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

### Requirement: Goal rows
Goals SHALL be listed one below another in rows of one height, whatever their type, status or missing values. A row SHALL show the deadline with the time left at the top left, the name below it, the target in a larger size at the right with the current value under it, and the progress bar, if any, along the bottom. Text that does not fit SHALL be cut with an ellipsis on one line, with the full name as a tooltip.

#### Scenario: Row with progress
- **WHEN** an FTP goal from 255 to 280 W is at 265 W and due 2027-06-01
- **THEN** the date is above the name, "280 W" is at the right in the larger size with "now 265" under it, and the bar at 40% is at the bottom

#### Scenario: Row without progress
- **WHEN** an `other` goal has no target
- **THEN** its row shows date and name and no empty bar

#### Scenario: Mixed goals
- **WHEN** the card shows an FTP goal with a bar, an `other` goal without target or deadline, and a race goal
- **THEN** the three rows have the same height

#### Scenario: Long name
- **WHEN** a goal has a name of 120 characters
- **THEN** its row has the same height as the others and the name ends with an ellipsis

### Requirement: Pace goals are for running
A new `threshold_pace` goal without a family SHALL be stored for run, and the dialog SHALL ask for no family. A swim pace goal stored earlier SHALL stay readable and editable.

#### Scenario: Pace goal without a family
- **WHEN** a client creates a `threshold_pace` goal without a family
- **THEN** it is stored for the family run

#### Scenario: Stored swim goal
- **WHEN** a swim pace goal exists from before
- **THEN** it is listed with its pace per 100 m and its status can be changed
