# planner Specification

## Purpose

The Planner screen: plan a Monday-Sunday week, compare plan with done, see projected form, and push the week to intervals.icu.

## Requirements

### Requirement: Week grid
The Planner SHALL show one Monday-Sunday week as seven days, opening on the week of the browser's local date, with previous, next and current-week controls. Each week SHALL have its own URL.

#### Scenario: Opens on the current week
- **WHEN** the user opens the Planner on Wednesday 2026-12-23
- **THEN** 2026-12-21 to 2026-12-27 are shown and today is marked

#### Scenario: Next week
- **WHEN** the user selects the next week
- **THEN** 2026-12-28 to 2027-01-03 are shown and the URL names that week, without a page reload

#### Scenario: Deep link to a week
- **WHEN** the user reloads on the URL of the week of 2027-01-04
- **THEN** that week is shown again

### Requirement: Day contents
Each day SHALL list its planned workouts (sport, name, effective duration, effective load, status) and its activities, a fulfilling activity together with its workout and unplanned ones on their own. Activities SHALL link to their detail.

#### Scenario: Done workout
- **WHEN** a planned run is done by an activity
- **THEN** the day shows it marked done with the activity's duration and load, linking to the activity

#### Scenario: Skipped workout
- **WHEN** a workout's status is `skipped`
- **THEN** it is shown as skipped and muted

#### Scenario: Unplanned activity
- **WHEN** a day has an activity that fulfils no workout
- **THEN** it is listed on that day as unplanned

### Requirement: Add and edit workouts
The user SHALL be able to add a workout to any day and edit or delete one in a form with date, sport, name, description and optional duration and load. While typing the description, the form SHALL show the estimated duration and load, mark an incomplete estimate, and warn about each ignored repeat header, saying a blank line before it makes intervals.icu repeat the block.

#### Scenario: Add a workout
- **WHEN** the user adds on Thursday an Indoor ride "Threshold" with description "- 1h Z2" and saves
- **THEN** Thursday shows "Threshold" with 1 h 0 min and load 42 without a page reload

#### Scenario: Estimate while typing
- **WHEN** the user types "- 10m Z1" and "- 5km Z3"
- **THEN** the form shows 10 min and load 4 and marks the estimate incomplete

#### Scenario: Delete a workout
- **WHEN** the user deletes a workout from its form
- **THEN** it disappears from its day without a page reload

#### Scenario: Ignored repeat warned
- **WHEN** the user types "- 10m Z2" followed directly by "3x" and "- 4m 95%"
- **THEN** the form warns that "3x" is ignored and suggests a blank line before it

### Requirement: Move workouts between days
The user SHALL be able to move a workout by dragging it onto another day and by changing its date in the form.

#### Scenario: Drag to another day
- **WHEN** the user drags a workout from Tuesday onto Thursday on desktop
- **THEN** it is shown on Thursday and stays there after a reload

#### Scenario: Change the date in the form
- **WHEN** the user changes a workout's date to next week and saves
- **THEN** it leaves the current week and is shown in the next week

### Requirement: Week summary and projected form
The Planner SHALL show the week's planned and done time and load, each day's form (TSB) with projected days marked, and the projected fitness, fatigue and form at week end.

#### Scenario: Summary shown
- **WHEN** the week plans 9000 s / load 120 and has done 5100 s / load 65
- **THEN** the summary shows planned 2 h 30 min and 120, done 1 h 25 min and 65

#### Scenario: Projected end of week
- **WHEN** Sunday has projected CTL 51.4, ATL 58.2 and TSB -6.8
- **THEN** the summary shows Fitness 51, Fatigue 58 and Form -7 marked as projected

### Requirement: Push from the Planner
The Planner's primary action SHALL push the shown week. The screen SHALL show the push state and last push time, and report a failed push with the workouts not sent. Without sync configured the action SHALL be unavailable, pointing to Settings.

#### Scenario: Push the week
- **WHEN** the user presses Push on a `not_pushed` week
- **THEN** it is pushed and shown as pushed with the push time, without a page reload

#### Scenario: Edit marks the week
- **WHEN** the user edits a workout in a pushed week
- **THEN** the week is shown as not pushed

#### Scenario: Push failed
- **WHEN** a push reports one failed workout
- **THEN** an error names it and the week stays not pushed

#### Scenario: Sync not configured
- **WHEN** the user opens the Planner without credentials configured
- **THEN** Push is unavailable and the screen links to Settings

### Requirement: Empty week
A week without workouts or activities SHALL show seven empty days with a hint to add a workout.

#### Scenario: Nothing planned
- **WHEN** the user opens a future week with nothing planned
- **THEN** seven empty days are shown with a hint to add a workout

### Requirement: Planner on a phone
The Planner SHALL be usable from 360 px: days stacked vertically, no horizontal scrolling, every workout movable through its form.

#### Scenario: Phone viewport
- **WHEN** the Planner is opened 390 px wide
- **THEN** all seven days, the summary and Push are reachable without horizontal scrolling
