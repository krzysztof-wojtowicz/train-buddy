# Spec Delta

## ADDED Requirements

### Requirement: Week picker
The Planner header SHALL hold a picker next to the title that shows the active week and opens a month calendar, where the month and the year can be picked too. A click on any day SHALL pick its whole week, Monday to Sunday, make it the active week in the URL and start the list with it. Away from the current week it SHALL offer "This week".

#### Scenario: A week years ago
- **WHEN** the user opens the picker, picks 2022, then March, and presses 3 March
- **THEN** the week of 28 February to 6 March 2022 is picked, and the picker offers "This week"

#### Scenario: Week outside the list
- **WHEN** that week is not among the loaded weeks
- **THEN** it is loaded, active and the first row, with later weeks below it

#### Scenario: Week further down the list
- **WHEN** the picked week is already loaded below the active one
- **THEN** it becomes the first row

### Requirement: Years of the week picker
The week picker SHALL offer the years from the one of the athlete's birth date, or from 2000 without one, up to two years ahead, in rising order. Earlier days SHALL NOT be pickable.

#### Scenario: Birth date known
- **WHEN** the birth date is 1992-05-10
- **THEN** the first year is 1992

#### Scenario: No birth date
- **WHEN** no birth date is stored
- **THEN** the first year is 2000

### Requirement: Planner header layout
The title and the week picker SHALL be vertically centred with the season summary in one row. Below 768 px the picker SHALL have a full row below the title, like the dates of Stats and Health.

#### Scenario: Header on a desktop
- **WHEN** the Planner is opened on a 1512 px viewport
- **THEN** the title, the picker and the summary have the same vertical centre

#### Scenario: Header on a phone
- **WHEN** the Planner is opened on a 402 px viewport
- **THEN** the picker is as wide as the page content, below the title

### Requirement: Alcohol in the check-in details
The details of a day's check-in SHALL show "Alcohol the day before" with its answer when there is one. It SHALL NOT add a circle to the day.

#### Scenario: Alcohol in the details
- **WHEN** the user presses the circles of a day whose check-in says a lot
- **THEN** the details end with "Alcohol the day before" and "A lot"
