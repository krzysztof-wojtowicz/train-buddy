# goals Specification

## Purpose

The athlete's training goals with a target and a deadline, and the progress the app computes toward them, shown on the Dashboard.

## Requirements

### Requirement: Goal records
The service SHALL store goals with a type (`ftp`, `threshold_pace`, `fitness`, `weekly_time`, `other`), a name of 1-120 characters, a status (`active`, `achieved`, `dropped`), an optional deadline and an optional linked season event. Every type but `other` SHALL need a target above zero; `other` SHALL have none. `threshold_pace` SHALL name the family run or swim, other types none.

#### Scenario: Create an FTP goal
- **WHEN** a client creates an `ftp` goal "FTP 280" with target 280 W and deadline 2027-06-01
- **THEN** the response holds a new ID, those values and the status `active`

#### Scenario: Goal without a number
- **WHEN** a client creates an `other` goal "Mobility twice a week" without a target
- **THEN** it is stored

#### Scenario: Invalid goal rejected
- **WHEN** a client sends an `ftp` goal without a target, an `other` goal with one, or a `threshold_pace` goal without a family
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

### Requirement: Finished goals
Achieved and dropped goals SHALL be hidden behind a control naming their number, and SHALL be told apart by a text label as well as color.

#### Scenario: Show finished goals
- **WHEN** two goals are achieved and one dropped and the user presses "Show finished (3)"
- **THEN** the three are listed below the active ones, labelled "Achieved" or "Dropped"

### Requirement: Goal dialog
"Add goal" and each goal row SHALL open the shared dialog. It SHALL ask only for the fields of the chosen type, in that type's unit, and show the current value next to the target. In editing, the type SHALL be fixed, the status changeable and deletion confirmed by a second press.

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

### Requirement: Goals refresh on return
When the user returns to the window, the Goals card SHALL load the current goals without showing placeholders again and without disturbing an open dialog.

#### Scenario: Goal added by Claude
- **WHEN** Claude saves a goal and the user returns to the Dashboard
- **THEN** the card shows it without a reload
