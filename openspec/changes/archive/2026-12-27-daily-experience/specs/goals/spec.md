# Spec Delta

## ADDED Requirements

### Requirement: Goal row layout
A goal row SHALL show the deadline with the time left at the top left, the name below it, the target in a larger size at the right with the current value under it, and the progress bar along the bottom when there is progress.

#### Scenario: Row with progress
- **WHEN** an FTP goal from 255 to 280 W is at 265 W and due 2027-06-01
- **THEN** the date is above the name, "280 W" is at the right in the larger size with "now 265" under it, and the bar at 40% is at the bottom

#### Scenario: Row without progress
- **WHEN** an `other` goal has no target
- **THEN** its row shows date and name and no empty bar

### Requirement: Pace goals are for running
A new `threshold_pace` goal without a family SHALL be stored for run, and the dialog SHALL ask for no family. A swim pace goal stored earlier SHALL stay readable and editable.

#### Scenario: Pace goal without a family
- **WHEN** a client creates a `threshold_pace` goal without a family
- **THEN** it is stored for the family run

#### Scenario: Stored swim goal
- **WHEN** a swim pace goal exists from before
- **THEN** it is listed with its pace per 100 m and its status can be changed

### Requirement: Status toggle spans the dialog
When editing a goal, the Active, Achieved and Dropped choice SHALL span the full width of the dialog body in three equal parts.

#### Scenario: Edit a goal
- **WHEN** the user opens a goal
- **THEN** the three choices have equal widths and together fill the dialog body

## MODIFIED Requirements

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

### Requirement: Finished goals
Achieved and dropped goals SHALL be hidden behind a button as wide as the card, in the style of "Load earlier weeks" in the Planner, that names their number, and SHALL be told apart by a text label as well as color.

#### Scenario: Show finished goals
- **WHEN** two goals are achieved and one dropped and the user presses "Show finished (3)"
- **THEN** the three are listed below the active ones, labelled "Achieved" or "Dropped"
