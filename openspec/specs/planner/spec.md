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
Each day SHALL show a header with its weekday and date, and its form (TSB) as a small muted value, in regular type when computed from the past and in italics when projected, with no "Projected" label. It SHALL be followed by its tiles: one tile per activity and one per planned workout without an activity. A workout fulfilled by an activity SHALL be one tile: the activity tile marked as planned with the workout's name.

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
- **THEN** its header shows form -9 in italics, with no "Projected" label

#### Scenario: Past day form
- **WHEN** Monday is in the past with TSB 3.2
- **THEN** its header shows form 3 in regular type

### Requirement: Move workouts between days
The user SHALL be able to move a workout dated today or later by dragging it onto another day from today on, and by changing its date in the dialog. Days before today SHALL NOT accept a drop. While dragging, the tile SHALL follow the pointer, the day under it SHALL show a greyed placeholder where the tile lands with the other tiles sliding aside in an animation, and on release the tile SHALL settle there. A day that refuses the drop SHALL show no placeholder.

#### Scenario: Drag to another day
- **WHEN** the user drags a workout from Thursday onto Saturday on desktop
- **THEN** it is shown on Saturday and stays there after a reload

#### Scenario: Change the date in the form
- **WHEN** the user changes a workout's date to next week and saves
- **THEN** it leaves the current week and is shown in the next week

#### Scenario: Drop on a past day refused
- **WHEN** the user drags a workout from Thursday onto Tuesday, today being Wednesday
- **THEN** Tuesday does not accept it and the workout stays on Thursday

#### Scenario: Placeholder in the target day
- **WHEN** the user drags a workout from Thursday over Saturday without releasing
- **THEN** Saturday shows a greyed placeholder, Thursday no longer shows the tile in place, and nothing is saved until release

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
Below 1100 px the Planner SHALL show the days stacked as an agenda, with the week header (week picker, summary, Push) staying visible at the top while the week view is scrolled, and scrolling away with it below the week view. It SHALL be usable from 360 px without horizontal scrolling, every workout dated today or later movable through its dialog.

#### Scenario: Phone viewport
- **WHEN** the Planner is opened 390 px wide
- **THEN** all seven days are stacked, the header stays at the top while scrolling, and nothing scrolls horizontally

#### Scenario: Desktop columns
- **WHEN** the Planner is opened at least 1100 px wide
- **THEN** the seven days are side by side across the full content width

#### Scenario: Header leaves with the week
- **WHEN** the user scrolls on a 390 px viewport past Sunday into the season section
- **THEN** the week header no longer covers the season section

### Requirement: Workout dialog fields
The workout dialog SHALL be laid out top to bottom as:
- the header with the title and, on the right, "From template";
- one full-width row with a single-date picker limited to today and later and the shared sport picker grouped by family, each taking half of the row, both without labels;
- name and note;
- a "Steps" heading, the workout profile, the step builder and the estimate.

It SHALL NOT offer manual duration or load. Text and number fields SHALL share the same inner padding.

#### Scenario: Past dates not selectable
- **WHEN** the user opens the date picker in the workout dialog on 2026-12-23
- **THEN** 2026-12-22 and earlier cannot be picked and 2026-12-23 can

#### Scenario: Sport picked by family
- **WHEN** the user opens the sport picker in the workout dialog
- **THEN** sports are grouped under their family headers with icons and only a sport can be picked

#### Scenario: No manual values
- **WHEN** the user opens the dialog for a new workout
- **THEN** it has no duration or load field, and date and sport share one row in equal halves

### Requirement: Activity tiles in the week
An activity tile SHALL show the sport color and icon, the name, moving time, distance (when present), load (when computed), RPE as "n/10" colored as on the detail screen and feel as the shared face, each value only when present. It SHALL link to the activity's detail.

#### Scenario: Tile of a run
- **WHEN** a day has a run of 3720 s, 12.1 km, load 64, RPE 7 and feel 4
- **THEN** its tile shows 1 h 2 min, 12.1 km, 64, 7/10 and the feel 4 face, and opens the run's detail

#### Scenario: Tile without feedback
- **WHEN** an indoor ride has no distance, RPE or feel
- **THEN** its tile shows moving time and load only

### Requirement: Planned tiles
A planned tile SHALL be outlined with a dashed border in the shared card surface and show the sport color and icon, name, effective duration, effective load, status and, when the workout has steps, a small workout profile. A value without an effective number SHALL be left out.

#### Scenario: Planned tile
- **WHEN** Thursday has a planned run "Intervals" with steps, effective duration 5100 s and load 97
- **THEN** its tile shows the run icon, "Intervals", 1 h 25 min, 97, "planned" and its profile, with a dashed outline

#### Scenario: Free text without estimate
- **WHEN** a padel workout has no steps
- **THEN** its tile shows the padel icon, name and status only, without a profile

### Requirement: Past workouts read-only
A planned workout dated before today SHALL open its dialog read-only: values, note and step summaries shown without edit fields, no Save, and Delete offered. It SHALL NOT be draggable.

#### Scenario: Open a skipped workout
- **WHEN** the user opens a skipped workout with steps from Monday, today being Wednesday
- **THEN** the dialog shows its values and step summaries read-only with Delete and Close and no Save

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

### Requirement: Add and edit workouts with steps
From today on, each day SHALL offer an add control that opens the workout dialog for that date, and a planned tile dated today or later SHALL open it for editing. A new workout SHALL start with one 15-minute warm-up at zone 1: power for ride sports, heart rate otherwise. While the steps are edited, the dialog SHALL show the estimated duration and load as two figures and, when incomplete, an "incomplete" badge.

#### Scenario: Add a workout
- **WHEN** the user adds on Thursday an Indoor ride "Threshold", replaces the warm-up with one 1-hour interval step at power zone 2 and saves
- **THEN** Thursday shows "Threshold" with 1 h 0 min and load 42 without a page reload

#### Scenario: Default warm-up
- **WHEN** the user opens the dialog for a new run
- **THEN** the step list holds one warm-up of 15 min at heart-rate zone 1

#### Scenario: Default warm-up for a ride
- **WHEN** the user opens the dialog for a new workout and picks an indoor ride before editing any step
- **THEN** the warm-up targets power zone 1

#### Scenario: Estimate while editing steps
- **WHEN** the steps are 10 minutes at power zone 1 and 5 km at heart-rate zone 3, and the family has no average speed
- **THEN** the dialog shows 10 min and load 4 with an "incomplete" badge

#### Scenario: Delete a workout
- **WHEN** the user deletes a workout from its dialog and confirms
- **THEN** it disappears from its day without a page reload

#### Scenario: No add in the past
- **WHEN** the user views the current week on Wednesday
- **THEN** Monday and Tuesday have no add control, Wednesday to Sunday have one

### Requirement: Step rows
The step builder SHALL list each step as a collapsed block with a colored bar on its left for its type, summarizing type, length and target; repeats are a framed block showing their count. Pressing a block SHALL expand it in place to edit type, length and target, and remove it. Only one block SHALL be expanded at a time.

#### Scenario: Collapsed summary
- **WHEN** the dialog shows a 1 km interval at 3:30/km inside a 10x repeat
- **THEN** the block reads "Interval", "1 km", "3:30 /km" with the interval bar, inside a block labelled 10x

#### Scenario: Expand one row
- **WHEN** a warm-up block is expanded and the user presses the interval block
- **THEN** the interval block is expanded and the warm-up block collapses

#### Scenario: Remove a step
- **WHEN** the user removes the rest step from an expanded block
- **THEN** it is gone from the list and the estimate updates

### Requirement: Step length in the builder
An expanded step SHALL offer the length as time, distance or lap; a lap step SHALL have a planned time, 10 minutes by default. Time and distance SHALL be typed in a field that can be cleared and retyped freely; the value is kept when the field holds a valid number above zero, and an invalid or empty field returns to the last valid value when left.

#### Scenario: Retype a duration
- **WHEN** the user clears the minutes of a 10-minute step, types "30" and leaves the field
- **THEN** the step lasts 30 min

#### Scenario: Lap length
- **WHEN** the user picks lap for a warm-up
- **THEN** the length field asks for the planned minutes, prefilled with 10, and the block reads "Warm up", "10 min until lap"

### Requirement: Step targets in the builder
An expanded step SHALL offer target none, heart rate, pace or power. Heart rate, pace and power SHALL offer a zone or an absolute value. An absolute value SHALL have a "from" field and an optional "to" field for a range. Pace SHALL be entered as min:s per km, or per 100 m for swim sports. The default target kind for a new step SHALL be pace for run and swim sports, power for ride sports and heart rate otherwise.

#### Scenario: Pace entry
- **WHEN** the user sets an interval's target to pace, absolute, from "3:30"
- **THEN** the block reads "3:30 /km" and the estimate counts the 1 km step as 3 min 30 s

#### Scenario: Swim pace unit
- **WHEN** the workout sport is a swim and the user picks a pace target
- **THEN** the pace is entered per 100 m

#### Scenario: Default target kind
- **WHEN** the user adds a repeat to a ride workout
- **THEN** its steps' target kind is preset to power

### Requirement: Zone picker
A zone SHALL be picked in the app's own popover picker, in the style of the sport picker, listing the athlete's zones with their bounds for heart rate (bpm), power (watts) and pace (per km or per 100 m), an open top zone as "from", or Z1 to Z7 without bounds when the zones are unknown.

#### Scenario: Pick a heart-rate zone
- **WHEN** the run heart-rate zones end at 157, 167 and 176 bpm and the user opens the zone list of a heart-rate target
- **THEN** zone 2 reads "Z2 · 158-167 bpm" and picking it sets zone 2

#### Scenario: Pick a power zone
- **WHEN** the ride FTP is 200 W with power zones ending at 55, 75 and 90 percent, and the user opens the zone picker of a power target
- **THEN** zone 2 reads "Z2 · 111-150 W" in the app's picker, not a native select

#### Scenario: Open top zone
- **WHEN** power zone 7 starts at 301 W with no upper bound
- **THEN** it reads "Z7 · 301+ W"

### Requirement: Compact date picker
The dialog's date picker SHALL be a compact calendar: month and arrows, weekday initials and a grid of day numbers, with today and the chosen day marked. The chosen date in its trigger field SHALL be vertically centred, like the sport picker next to it.

#### Scenario: Today and chosen day marked
- **WHEN** the user opens the date picker on 2026-12-23 for a workout on 2026-12-25
- **THEN** 2026-12-23 is marked as today and 2026-12-25 as chosen

### Requirement: Order within a day
A dropped workout SHALL keep the position among the day's planned tiles where it was dropped, also when dropped within its own day, and that order SHALL persist.

#### Scenario: Drop above another workout
- **WHEN** Saturday has the planned workouts "Easy run" then "Strength", and the user drops "Intervals" from Thursday above "Easy run"
- **THEN** Saturday shows "Intervals", "Easy run", "Strength" in that order, also after a reload

#### Scenario: Reorder within a day
- **WHEN** Saturday has "Easy run" then "Strength", and the user drags "Strength" above "Easy run"
- **THEN** Saturday shows "Strength" then "Easy run", also after a reload

### Requirement: Adding steps and repeats
"+ Step" SHALL append a step copying the previous step, or when the list is empty a 15-minute warm-up at zone 1 of power for ride sports and of heart rate otherwise. "+ Repeat" SHALL append a 5x repeat with an interval and a rest step. A repeat SHALL offer its count and its own "+ Step".

#### Scenario: First step
- **WHEN** the user presses "+ Step" in an empty builder of a run
- **THEN** a 15-minute warm-up at heart-rate zone 1 is added

#### Scenario: Copy the previous step
- **WHEN** the last step is 15 min at heart-rate zone 1 and the user presses "+ Step"
- **THEN** a second 15 min step at heart-rate zone 1 is added

#### Scenario: Add a repeat
- **WHEN** the user presses "+ Repeat" and sets its count to 10
- **THEN** a 10x block with an interval and a rest step is added

### Requirement: Reordering steps
Steps SHALL be reorderable by dragging a block's handle and by up and down buttons in an expanded block. While dragging, the block SHALL follow the pointer, the other blocks SHALL slide aside with an animation, and a greyed placeholder SHALL show where it lands; on release it SHALL settle there. Moving a step past the edge of a repeat SHALL move it into or out of that repeat. A repeat SHALL move as a whole by its handle and buttons.

#### Scenario: Move up by button
- **WHEN** the user presses up on the cool-down step below a repeat
- **THEN** it becomes the last step inside the repeat

#### Scenario: Drag a repeat
- **WHEN** the user drags a repeat above the warm-up and releases it
- **THEN** the repeat with all its steps comes first

#### Scenario: Placeholder while dragging
- **WHEN** the user drags the cool-down over the warm-up without releasing
- **THEN** a greyed placeholder stands first, the warm-up has moved down, and nothing is changed until release

### Requirement: Workout profile
Between the "Steps" heading and the step list the dialog SHALL show a profile bar: one segment per expanded step, its width proportional to duration. Warm-ups SHALL be blue, cool-downs green and rests grey. An interval's color and height SHALL follow the zone of its intensity, higher zones taller and warmer; other steps' heights SHALL follow their intensity. Segments without duration or intensity SHALL be drawn at a minimal size.

#### Scenario: Profile of intervals
- **WHEN** the workout is a warm-up, 10x interval and rest, and a cool-down
- **THEN** the profile shows 22 segments with the intervals tallest, the warm-up blue, the rests grey and the cool-down green

#### Scenario: Interval color by zone
- **WHEN** one interval is at power zone 2 and another at power zone 5
- **THEN** the zone 5 interval is taller and drawn in the zone 5 color

### Requirement: Missing threshold hint
When the estimate lists an unknown value, the dialog SHALL say which one is missing and where it comes from.

#### Scenario: Threshold pace missing
- **WHEN** the estimate lists `threshold_pace`
- **THEN** the dialog says "Set threshold pace in intervals.icu to estimate the load of pace steps"

#### Scenario: Average speed missing
- **WHEN** the estimate lists `average_speed`
- **THEN** the dialog says that distance steps without a pace need recent activities of this sport

### Requirement: Dialog messages
Error and success messages in the workout dialog SHALL keep a clear gap from the fields around them.

#### Scenario: Error message spacing
- **WHEN** saving a template fails
- **THEN** the error message is shown with space above and below, not touching any field

### Requirement: Planner sections
The Planner SHALL show, from top to bottom, the week view and then the season section with the year calendar and the season summary. From 1100 px the summary SHALL be a column right of the calendar, staying in view while the calendar scrolls. Below that it SHALL be shown above the calendar.

#### Scenario: Desktop sections
- **WHEN** the Planner is opened 1280 px wide
- **THEN** the week view spans the full width, and below it the calendar and the summary sit side by side

#### Scenario: Phone sections
- **WHEN** the Planner is opened 390 px wide
- **THEN** the order is week view, summary, calendar

### Requirement: Events in the week view
Each day header in the week view SHALL show a small chip per event covering that day, in the event color, with "A", "B" or "C" before a race's name. Pressing a chip SHALL open the event dialog.

#### Scenario: Race chip
- **WHEN** an A race "Mazury Cup" covers Saturday and Sunday of the shown week
- **THEN** both day headers show a chip "A · Mazury Cup" in the race A color

#### Scenario: Open an event from a chip
- **WHEN** the user presses a trip chip
- **THEN** the event dialog opens with that trip for editing
