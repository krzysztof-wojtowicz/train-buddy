# planner Specification

## Purpose

The Planner screen is where the athlete plans a Monday-to-Sunday week, sees how the plan compares with what was done and where it leaves their form, and pushes the week to intervals.icu.

## Requirements

### Requirement: Week grid
The Planner SHALL show one Monday-to-Sunday week as seven days, opening on the week that contains the browser's local date, with controls for the previous week, the next week and the current week. Each week SHALL have its own URL.

#### Scenario: Opens on the current week
- **WHEN** the user opens the Planner on Wednesday 2026-12-23
- **THEN** the days 2026-12-21 to 2026-12-27 are shown and today is marked

#### Scenario: Next week
- **WHEN** the user selects the next week
- **THEN** the days 2026-12-28 to 2027-01-03 are shown and the URL names that week, without a page reload

#### Scenario: Deep link to a week
- **WHEN** the user reloads the browser on the URL of the week of 2027-01-04
- **THEN** that week is shown again

### Requirement: Day contents
Each day SHALL list its planned workouts with sport, name, effective duration, effective load and status, and the activities done that day. A fulfilling activity SHALL be shown with its planned workout, and unplanned activities on their own. Activities SHALL link to their detail screen.

#### Scenario: Done workout
- **WHEN** a planned run is done by an activity
- **THEN** the day shows the planned run marked done together with the activity's duration and load, linking to the activity

#### Scenario: Skipped workout
- **WHEN** a planned workout's status is `skipped`
- **THEN** it is shown as skipped and visually muted

#### Scenario: Unplanned activity
- **WHEN** a day holds an activity that fulfils no planned workout
- **THEN** it is listed on that day as unplanned

### Requirement: Add and edit workouts
The user SHALL be able to add a workout to any day and to edit or delete an existing one in a form with date, sport, name, description and optional duration and load. While the description is typed, the form SHALL show the estimated duration and load, mark an incomplete estimate, and warn about each ignored repeat header, saying a blank line before it makes intervals.icu repeat the block.

#### Scenario: Add a workout
- **WHEN** the user adds a workout on Thursday with sport Indoor ride, name "Threshold" and description "- 1h Z2", and saves
- **THEN** Thursday shows "Threshold" with 1 h 0 min and load 42 without a page reload

#### Scenario: Estimate while typing
- **WHEN** the user types "- 10m Z1" and "- 5km Z3" into the description
- **THEN** the form shows 10 min and load 4 and marks the estimate as incomplete

#### Scenario: Delete a workout
- **WHEN** the user deletes a workout from its form
- **THEN** it disappears from its day without a page reload

#### Scenario: Ignored repeat warned
- **WHEN** the user types "- 10m Z2" followed directly by "3x" and "- 4m 95%"
- **THEN** the form warns that "3x" is ignored and suggests a blank line before it

### Requirement: Move workouts between days
The user SHALL be able to move a workout to another day by dragging it onto that day, and by changing its date in the form.

#### Scenario: Drag to another day
- **WHEN** the user drags a workout from Tuesday onto Thursday on a desktop browser
- **THEN** the workout is shown on Thursday and stays there after a reload

#### Scenario: Change the date in the form
- **WHEN** the user changes a workout's date to a day of the next week and saves
- **THEN** it disappears from the current week and is shown in the next week

### Requirement: Week summary and projected form
The Planner SHALL show the week's planned and done time and load, and each day's form (TSB) with projected days visibly marked, plus the projected fitness, fatigue and form at the end of the week.

#### Scenario: Summary shown
- **WHEN** the week plans 9000 s with load 120 and has done 5100 s with load 65
- **THEN** the summary shows planned 2 h 30 min and 120, done 1 h 25 min and 65

#### Scenario: Projected end of week
- **WHEN** the week's Sunday has projected CTL 51.4, ATL 58.2 and TSB -6.8
- **THEN** the summary shows Fitness 51, Fatigue 58 and Form -7 marked as projected

### Requirement: Push from the Planner
The Planner's primary action SHALL push the shown week to intervals.icu. The screen SHALL show the week's push state and last push time, and report a failed push with the workouts that were not sent. When sync is not configured the action SHALL be unavailable with a pointer to Settings.

#### Scenario: Push the week
- **WHEN** the user presses Push on a week that reports `not_pushed`
- **THEN** the week is pushed and the screen shows it as pushed with the push time, without a page reload

#### Scenario: Edit marks the week
- **WHEN** the user edits a workout in a pushed week
- **THEN** the screen shows the week as not pushed

#### Scenario: Push failed
- **WHEN** a push reports that one workout failed
- **THEN** the screen shows an error naming that workout and the week stays not pushed

#### Scenario: Sync not configured
- **WHEN** the user opens the Planner while intervals.icu credentials are not configured
- **THEN** the Push action is unavailable and the screen links to Settings

### Requirement: Empty week
A week without planned workouts or activities SHALL show its seven empty days with a short hint to add a workout.

#### Scenario: Nothing planned
- **WHEN** the user opens a future week with no planned workouts
- **THEN** seven empty days are shown with a hint to add a workout

### Requirement: Planner on a phone
The Planner SHALL be usable from 360 px width: days are stacked vertically, nothing requires horizontal scrolling, and every workout can be moved through its form.

#### Scenario: Phone viewport
- **WHEN** the Planner is opened on a 390 px wide viewport
- **THEN** all seven days, the summary and the Push action are reachable without horizontal scrolling
