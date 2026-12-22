# planner Specification

## Purpose

The Planner screen: plan a Monday-Sunday week, compare plan with done, see projected form, and push the week to intervals.icu.

## Requirements

### Requirement: Week grid
The Planner SHALL show one Monday-Sunday week as seven days across the full content width, opening on the week of the browser's local date. Its header SHALL hold the shared week picker with previous and next arrows without a limit and a week list from 4 weeks before to 8 weeks after the current week, labelled "This week", "Last week", "Next week" or the date range. Each week SHALL have its own URL.

#### Scenario: Opens on the current week
- **WHEN** the user opens the Planner on Wednesday 2026-12-23
- **THEN** 2026-12-21 to 2026-12-27 are shown, the picker reads "This week" and today is highlighted

#### Scenario: Next week
- **WHEN** the user presses the next arrow
- **THEN** 2026-12-28 to 2027-01-03 are shown, the picker reads "Next week" and the URL names that week, without a page reload

#### Scenario: Far future week
- **WHEN** the user presses next on the week 8 weeks after the current one
- **THEN** the following week is shown

#### Scenario: Pick from the week list
- **WHEN** the user opens the week list on the current week
- **THEN** it holds 13 entries from 4 weeks before to 8 weeks after, and picking "Next week" shows that week

#### Scenario: Deep link to a week
- **WHEN** the user reloads on the URL of the week of 2027-01-04
- **THEN** that week is shown again

### Requirement: Day contents
Each day SHALL show a header with its weekday and date, and its form (TSB) as a small muted value marked when projected, followed by its tiles: one tile per activity and one per planned workout without an activity. A workout fulfilled by an activity SHALL be one tile: the activity tile marked as planned with the workout's name.

#### Scenario: Done workout
- **WHEN** a planned run "Easy run" is done by an activity
- **THEN** the day shows one activity tile marked "Planned: Easy run", linking to the activity

#### Scenario: Skipped workout
- **WHEN** a workout's status is `skipped`
- **THEN** its planned tile is shown muted and marked skipped

#### Scenario: Unplanned activity
- **WHEN** a day has an activity that fulfils no workout
- **THEN** it is shown as an activity tile without a planned mark

#### Scenario: Day form
- **WHEN** Thursday is projected with TSB -9.4
- **THEN** its header shows form -9 marked as projected

### Requirement: Add and edit workouts
From today on, each day SHALL offer an add control that opens the workout dialog for that date, and a planned tile dated today or later SHALL open it for editing. While the description is typed, the dialog SHALL show the estimated duration and load, mark an incomplete estimate, and warn about each ignored repeat header, saying a blank line before it makes intervals.icu repeat the block.

#### Scenario: Add a workout
- **WHEN** the user adds on Thursday an Indoor ride "Threshold" with description "- 1h Z2" and saves
- **THEN** Thursday shows "Threshold" with 1 h 0 min and load 42 without a page reload

#### Scenario: Estimate while typing
- **WHEN** the user types "- 10m Z1" and "- 5km Z3"
- **THEN** the form shows 10 min and load 4 and marks the estimate incomplete

#### Scenario: Delete a workout
- **WHEN** the user deletes a workout from its dialog and confirms
- **THEN** it disappears from its day without a page reload

#### Scenario: Ignored repeat warned
- **WHEN** the user types "- 10m Z2" followed directly by "3x" and "- 4m 95%"
- **THEN** the form warns that "3x" is ignored and suggests a blank line before it

#### Scenario: No add in the past
- **WHEN** the user views the current week on Wednesday
- **THEN** Monday and Tuesday have no add control, Wednesday to Sunday have one

### Requirement: Move workouts between days
The user SHALL be able to move a workout dated today or later by dragging it onto another day from today on, and by changing its date in the dialog. Days before today SHALL NOT accept a drop.

#### Scenario: Drag to another day
- **WHEN** the user drags a workout from Thursday onto Saturday on desktop
- **THEN** it is shown on Saturday and stays there after a reload

#### Scenario: Change the date in the form
- **WHEN** the user changes a workout's date to next week and saves
- **THEN** it leaves the current week and is shown in the next week

#### Scenario: Drop on a past day refused
- **WHEN** the user drags a workout from Thursday onto Tuesday, today being Wednesday
- **THEN** Tuesday does not accept it and the workout stays on Thursday

### Requirement: Week summary and projected form
The Planner header SHALL show a summary bar with the week's planned and done time and load, and the fitness, fatigue and form at week end, marked as projected when Sunday is projected.

#### Scenario: Summary shown
- **WHEN** the week plans 9000 s / load 120 and has done 5100 s / load 65
- **THEN** the summary shows planned 2 h 30 min and 120, done 1 h 25 min and 65

#### Scenario: Projected end of week
- **WHEN** Sunday has projected CTL 51.4, ATL 58.2 and TSB -6.8
- **THEN** the summary shows Fitness 51, Fatigue 58 and Form -7 marked as projected

### Requirement: Push from the Planner
The Planner's only primary action SHALL be Push for the shown week, in the header. The push state SHALL be shown as a chip next to it: "Pushed" with the last push time, "Not pushed" or "Nothing to push". A failed push SHALL be reported with the workouts not sent. Without sync configured Push SHALL be disabled, pointing to Settings.

#### Scenario: Push the week
- **WHEN** the user presses Push on a `not_pushed` week
- **THEN** it is pushed and the chip shows "Pushed" with the push time, without a page reload

#### Scenario: Edit marks the week
- **WHEN** the user edits a workout in a pushed week
- **THEN** the chip shows "Not pushed"

#### Scenario: Push failed
- **WHEN** a push reports one failed workout
- **THEN** an error names it and the week stays not pushed

#### Scenario: Sync not configured
- **WHEN** the user opens the Planner without credentials configured
- **THEN** Push is disabled and the screen links to Settings

### Requirement: Empty week
A week without workouts or activities SHALL show seven empty days. If any of them is today or later, it SHALL show a hint to add a workout.

#### Scenario: Nothing planned
- **WHEN** the user opens a future week with nothing planned
- **THEN** seven empty days are shown with a hint to add a workout

#### Scenario: Empty past week
- **WHEN** the user opens a past week without activities or workouts
- **THEN** seven empty days are shown without add controls or hint

### Requirement: Planner on a phone
Below 1100 px the Planner SHALL show the days stacked as an agenda, with the header (week picker, summary, Push) staying visible at the top while scrolling. It SHALL be usable from 360 px without horizontal scrolling, every workout dated today or later movable through its dialog.

#### Scenario: Phone viewport
- **WHEN** the Planner is opened 390 px wide
- **THEN** all seven days are stacked, the header stays at the top while scrolling, and nothing scrolls horizontally

#### Scenario: Desktop columns
- **WHEN** the Planner is opened at least 1100 px wide
- **THEN** the seven days are side by side across the full content width

### Requirement: Workout dialog fields
The workout dialog SHALL hold a single-date picker limited to today and later, the shared sport picker grouped by family, name, description and optional duration and load, all in the shared field styles.

#### Scenario: Past dates not selectable
- **WHEN** the user opens the date picker in the workout dialog on 2026-12-23
- **THEN** 2026-12-22 and earlier cannot be picked and 2026-12-23 can

#### Scenario: Sport picked by family
- **WHEN** the user opens the sport picker in the workout dialog
- **THEN** sports are grouped under their family headers with icons and only a sport can be picked

### Requirement: Activity tiles in the week
An activity tile SHALL show the sport color and icon, the name, moving time, distance (when present), load (when computed), RPE as "n/10" colored as on the detail screen and feel as the shared face, each value only when present. It SHALL link to the activity's detail.

#### Scenario: Tile of a run
- **WHEN** a day has a run of 3720 s, 12.1 km, load 64, RPE 7 and feel 4
- **THEN** its tile shows 1 h 2 min, 12.1 km, 64, 7/10 and the feel 4 face, and opens the run's detail

#### Scenario: Tile without feedback
- **WHEN** an indoor ride has no distance, RPE or feel
- **THEN** its tile shows moving time and load only

### Requirement: Planned tiles
A planned tile SHALL be outlined with a dashed border in the shared card surface and show the sport color and icon, name, effective duration, effective load and status. A value without an effective number SHALL be left out.

#### Scenario: Planned tile
- **WHEN** Thursday has a planned run "Intervals" with effective duration 4200 s and load 85
- **THEN** its tile shows the run icon, "Intervals", 1 h 10 min, 85 and "planned" with a dashed outline

#### Scenario: Free text without estimate
- **WHEN** a padel workout has no effective duration or load
- **THEN** its tile shows the padel icon, name and status only

### Requirement: Past workouts read-only
A planned workout dated before today SHALL open its dialog read-only: values shown without edit fields, no Save, and Delete offered. It SHALL NOT be draggable.

#### Scenario: Open a skipped workout
- **WHEN** the user opens a skipped workout from Monday, today being Wednesday
- **THEN** the dialog shows its values read-only with Delete and Close and no Save

#### Scenario: Delete a past workout
- **WHEN** the user deletes that workout and confirms
- **THEN** it disappears from Monday without a page reload

#### Scenario: Past workout not draggable
- **WHEN** the user tries to drag a skipped workout from Monday
- **THEN** no drag starts

### Requirement: Delete needs confirmation
Deleting a workout SHALL need a second confirming press in the dialog; until then nothing is deleted.

#### Scenario: Delete not confirmed
- **WHEN** the user presses Delete and then closes the dialog
- **THEN** the workout is still listed
