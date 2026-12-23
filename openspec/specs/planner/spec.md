# planner Specification

## Purpose

The Planner screen: plan a Monday-Sunday week, compare plan with done, see projected form, and push the week to intervals.icu.

## Requirements

### Requirement: Day contents
Each day of the active week SHALL show its weekday and date and its form (TSB) as a small muted value, in italics when projected, followed by one tile per activity and per planned workout without an activity. A workout done by an activity SHALL be one activity tile with a muted line of a check mark and the workout's name (truncated with an ellipsis), its planned duration as the tooltip. Tile durations SHALL be whole minutes ("80 min"), never hours. No tile SHALL overflow its day.

#### Scenario: Done workout
- **WHEN** a planned run "Easy run" is done by an activity
- **THEN** the day shows one activity tile with a muted check-marked line "Easy run", linking to the activity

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
The user SHALL be able to move a workout dated today or later by dragging it onto another day of the active week from today on, and by changing its date in the dialog. No other day SHALL accept a drop. While dragging, the tile SHALL follow the pointer, the day under it SHALL show a greyed placeholder where the tile lands with the other tiles sliding aside in an animation, and on release the tile SHALL settle there. A day that refuses the drop SHALL show no placeholder.

#### Scenario: Drag to another day
- **WHEN** the user drags a workout from Thursday onto Saturday of the active week on desktop
- **THEN** it is shown on Saturday and stays there after a reload

#### Scenario: Change the date in the form
- **WHEN** the user changes a workout's date to next week and saves
- **THEN** it leaves the active week and is shown in the next week's row

#### Scenario: Drop on a past day refused
- **WHEN** the user drags a workout from Thursday onto Tuesday, today being Wednesday
- **THEN** Tuesday does not accept it and the workout stays on Thursday

#### Scenario: Placeholder in the target day
- **WHEN** the user drags a workout from Thursday over Saturday without releasing
- **THEN** Saturday shows a greyed placeholder, Thursday no longer shows the tile in place, and nothing is saved until release

#### Scenario: Drop on another week refused
- **WHEN** the user drags a workout of the active week onto a day of a compact week
- **THEN** that day shows no placeholder and the workout stays where it was

### Requirement: Week summary and projected form
The active week's header SHALL show, from top to bottom: its number and dates with the totals line and the sport split bar, a row per sport family with any time (icon, done time, distance and load, in aligned columns), the fitness, fatigue and form at week end as labelled stat blocks (italics when Sunday is projected), the Time bar, then the plan's focus and target time, and Push.

#### Scenario: Summary shown
- **WHEN** the week plans 9000 s / load 120 and has done 5100 s / load 65
- **THEN** the totals line shows 1 h 25 min and load "65 / 120", and the Time bar reads 1 h 25 min done and 2 h 30 min planned

#### Scenario: Projected end of week
- **WHEN** Sunday has projected CTL 51.4, ATL 58.2 and TSB -6.8
- **THEN** the header shows Fitness 51, Fatigue 58 and Form -7 as stat blocks in italics

#### Scenario: Active header order
- **WHEN** the active week's header is shown
- **THEN** it holds, in this order, the totals, the split bar, the sport rows, the stat blocks, the Time bar, the plan pickers and Push, and no Load bar

#### Scenario: Time bar
- **WHEN** the target is 5 h, planned time 3 h and done time 1 h
- **THEN** the bar's planned (blue) fill is 60 % wide and the done (green) fill 20 %, with no text under the bar, and its accessible label and title read "1 h 0 min done · 3 h 0 min planned · 5 h target"

#### Scenario: Sport rows
- **WHEN** the week has done a ride of 1 h 21 min / 21 km and a run of 31 min / 3.6 km
- **THEN** the header shows a ride row with 1 h 21 min and 21 km and a run row with 31 min and 3.6 km, each with its load

### Requirement: Push from the Planner
The Planner's only primary action SHALL be Push for the active week, in its header. The push state SHALL be shown as a chip next to it: "Pushed" (without date or time), "Not pushed" or "Nothing to push". Push SHALL be disabled when there is nothing to push, and while a push runs it SHALL be disabled and read "Pushing...". A failed push SHALL be reported with the workouts not sent. Without sync configured Push SHALL be disabled, pointing to Settings.

#### Scenario: Push the week
- **WHEN** the user presses Push on a `not_pushed` active week
- **THEN** it is pushed and the chip shows only "Pushed", without a page reload

#### Scenario: Edit marks the week
- **WHEN** the user edits a workout in a pushed week
- **THEN** the chip shows "Not pushed"

#### Scenario: Push is disabled when there is nothing to push
- **WHEN** the active week's state is `empty`
- **THEN** Push is disabled

#### Scenario: Push shows a busy state while the request runs
- **WHEN** the user presses Push and the request is pending
- **THEN** the button reads "Pushing..." and is disabled

#### Scenario: Push failed
- **WHEN** a push reports one failed workout
- **THEN** an error names it and the week stays not pushed

#### Scenario: Sync not configured
- **WHEN** the user opens the Planner without credentials configured
- **THEN** Push is disabled and the screen links to Settings

### Requirement: Empty week
An active week without workouts or activities SHALL show seven empty days. A compact week without workouts or activities SHALL show seven empty day cells. No empty week SHALL show a hint text. An empty event lane cell SHALL show a grey placeholder bar.

#### Scenario: Nothing planned
- **WHEN** the user activates a future week with nothing planned
- **THEN** seven empty days are shown, with an add control on each day from today on and no hint

#### Scenario: Empty past week
- **WHEN** the user activates a past week without activities or workouts
- **THEN** seven empty days are shown without add controls

#### Scenario: Empty compact week
- **WHEN** a compact future week has nothing planned
- **THEN** its row shows seven empty day cells and no hint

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
Activity cards (Planner, Activities list, Dashboard last activity) SHALL share one layout: sport icon and name, then time, distance and load (muted after a divider), then RPE as "n/10" and the feel face on one fixed line, each value only when present, and a small profile of the activity (activity-segments / Activity profile). A week tile SHALL link to the activity's detail.

#### Scenario: Tile of a run
- **WHEN** a day of the active week has a run of 3720 s, 12.1 km, load 64, RPE 7 and feel 4
- **THEN** its tile shows 62 min, 12.1 km, 64, 7/10 and the feel 4 face, and opens the run's detail

#### Scenario: Tile without feedback
- **WHEN** an indoor ride has no distance, RPE or feel
- **THEN** its tile shows moving time and load only

#### Scenario: Week tile profile
- **WHEN** a day of the active week has a ride with 10 device segments
- **THEN** its tile shows a small profile of 10 segments drawn like a planned workout's profile

### Requirement: Planned tiles
In the active week, a planned tile SHALL be outlined with a dashed border in the shared card surface and show the sport color and icon, name, effective duration, effective load, status and, when the workout has steps, a small workout profile. A value without an effective number SHALL be left out.

#### Scenario: Planned tile
- **WHEN** Thursday of the active week has a planned run "Intervals" with steps, effective duration 5100 s and load 97
- **THEN** its tile shows the run icon, "Intervals", 85 min, 97, "planned" and its profile, with a dashed outline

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
From today on, each day of the active week SHALL offer an add control that opens the workout dialog for that date, and a planned tile dated today or later SHALL open it for editing. A new workout SHALL start with one 15-minute warm-up at zone 1: power for ride sports, heart rate otherwise. While the steps are edited, the dialog SHALL show the estimated duration and load as two figures and, when incomplete, an "incomplete" badge, above the "Steps" heading.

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

#### Scenario: Estimate block reserved
- **WHEN** the dialog opens and the estimate has not arrived
- **THEN** the duration and load block is shown with "–" for both figures and the dialog does not resize when the estimate arrives

#### Scenario: Estimate above the steps
- **WHEN** the dialog is open with a step list
- **THEN** the estimate figures appear before the "Steps" heading

#### Scenario: Delete a workout
- **WHEN** the user deletes a workout from its dialog and confirms
- **THEN** it disappears from its day without a page reload

#### Scenario: No add in the past
- **WHEN** the current week is active on Wednesday
- **THEN** Monday and Tuesday have no add control, Wednesday to Sunday have one

#### Scenario: No add in compact weeks
- **WHEN** next week is compact
- **THEN** none of its days has an add control

### Requirement: Step rows
The step builder SHALL list each step as a collapsed block with a colored bar on its left for its type (warm-up, interval, steady, rest, cool-down, other), summarizing type, length and target, with the type in the primary text color and the length and target muted; repeats are a framed block showing their count with a header band, their steps indented below. Move up, move down and remove (×) SHALL always show on the right; field units show inside, muted. Only one block SHALL be expanded at a time.

#### Scenario: Row controls stay on the right
- **WHEN** the dialog shows a collapsed block and the user expands it
- **THEN** the block's row has move up, move down and remove, and the expanded editor has none

#### Scenario: Absolute fields on one row
- **WHEN** the user picks an absolute heart-rate target
- **THEN** the two fields are on one row without text labels, each with "bpm" inside the field

#### Scenario: Collapsed summary
- **WHEN** the dialog shows a 1 km interval at 3:30/km inside a 10x repeat
- **THEN** the block reads "Interval", "1 km", "3:30 /km" with the interval bar, inside a block labelled 10x

#### Scenario: Type and detail
- **WHEN** the dialog shows a 3 min interval
- **THEN** its block shows "Interval" in the primary text color and "3 min" muted

#### Scenario: Other step type
- **WHEN** the user expands a block and picks the type "Other"
- **THEN** the step has the type other and its block shows "Other" with a grey bar

#### Scenario: Steady step type
- **WHEN** the user expands a block and picks the type "Steady"
- **THEN** the step has the type steady and its block shows "Steady" with the steady bar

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
"+ Step" SHALL append a step copying the previous step, or when the list is empty a 15-minute warm-up at zone 1 of power for ride sports and of heart rate otherwise. "+ Repeat" SHALL append a 5x repeat with an interval and a rest step. The two buttons SHALL sit side by side at half the width each, and there SHALL be no other "+ Step" button: a step enters a repeat by dragging. A repeat SHALL offer its count, written as "x" followed by the count field.

#### Scenario: First step
- **WHEN** the user presses "+ Step" in an empty builder of a run
- **THEN** a 15-minute warm-up at heart-rate zone 1 is added

#### Scenario: Copy the previous step
- **WHEN** the last step is 15 min at heart-rate zone 1 and the user presses "+ Step"
- **THEN** a second 15 min step at heart-rate zone 1 is added

#### Scenario: One add row
- **WHEN** the builder holds a repeat
- **THEN** exactly one "+ Step" button exists, next to "+ Repeat", and the repeat shows "x" before its count field

#### Scenario: Add a repeat
- **WHEN** the user presses "+ Repeat" and sets its count to 10
- **THEN** a 10x block with an interval and a rest step is added

### Requirement: Reordering steps
Steps SHALL be reorderable by dragging a block's handle and by up and down buttons on every block. While dragging, the block SHALL follow the pointer, the other blocks SHALL slide aside with an animation, and a greyed placeholder SHALL show where it lands; on release it SHALL settle there. Moving a step past the edge of a repeat SHALL move it into or out of that repeat. A repeat SHALL move as a whole by its handle and buttons.

#### Scenario: Move up by button
- **WHEN** the user presses up on the cool-down step below a repeat
- **THEN** it becomes the last step inside the repeat

#### Scenario: Drag into a repeat
- **WHEN** the user drags the warm-up between the two steps of a repeat and releases it
- **THEN** the repeat holds the interval, the warm-up and the rest, in that order

#### Scenario: Drag a repeat
- **WHEN** the user drags a repeat above the warm-up and releases it
- **THEN** the repeat with all its steps comes first

#### Scenario: Placeholder while dragging
- **WHEN** the user drags the cool-down over the warm-up without releasing
- **THEN** a greyed placeholder stands first, the warm-up has moved down, and nothing is changed until release

### Requirement: Workout profile
Between the "Steps" heading and the step list the dialog SHALL show a profile bar: one segment per expanded step, its width proportional to duration. Warm-ups SHALL be blue, cool-downs green and rests and other steps grey. An interval's or steady step's color and height SHALL follow the zone of its intensity, higher zones taller and warmer; other steps' heights SHALL follow their intensity. Segments without duration or intensity SHALL be drawn at a minimal size. Activity profiles SHALL be drawn the same way.

#### Scenario: Profile of intervals
- **WHEN** the workout is a warm-up, 10x interval and rest, and a cool-down
- **THEN** the profile shows 22 segments with the intervals tallest, the warm-up blue, the rests grey and the cool-down green

#### Scenario: Profile of an other step
- **WHEN** the workout has one other step
- **THEN** its segment is drawn in the grey step color

#### Scenario: Interval color by zone
- **WHEN** one interval is at power zone 2 and another at power zone 5
- **THEN** the zone 5 interval is taller and drawn in the zone 5 color

#### Scenario: Steady color by zone
- **WHEN** the workout has one steady step at power zone 2
- **THEN** its segment is drawn in the zone 2 color at the zone 2 height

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
The Planner SHALL show, from top to bottom, the season summary bar, the control to load earlier weeks and the week list.

#### Scenario: Desktop sections
- **WHEN** the Planner is opened 1280 px wide
- **THEN** the summary bar spans the full width above the week list

#### Scenario: Phone sections
- **WHEN** the Planner is opened 390 px wide
- **THEN** the order is summary bar, load earlier weeks, week list

### Requirement: Active week header layout
In the active week's header the labels (Time, Fitness...) SHALL be small and muted and the numbers emphasised. On desktop the header SHALL span the event lane and the day cells, so its height equals the lane plus the days, in compact and active weeks, and they SHALL grow together.

#### Scenario: Labelled header
- **WHEN** the active week's header is shown
- **THEN** Time, Focus and Target carry small muted labels and Fitness, Fatigue and Form sit in stat blocks

### Requirement: Week list
The Planner SHALL show a vertical list of Monday-Sunday weeks. From 1100 px each week SHALL be a row with its week header on the left and its seven days as equal columns across the remaining width, the same in every week. It SHALL open with last week at the top, the current week below it as the active week, and later weeks after them. The active week SHALL be in the URL, and opening that URL SHALL show the week before it at the top and it as the active week. Today SHALL be highlighted.

#### Scenario: Opens on the current week
- **WHEN** the user opens the Planner on Wednesday 2026-12-23
- **THEN** the first row is 2026-12-14 to 2026-12-20, the second is 2026-12-21 to 2026-12-27 and is active, later weeks follow, and 23 Dec is highlighted

#### Scenario: Deep link to a week
- **WHEN** the user reloads on the URL of the active week of 2027-01-04
- **THEN** the first row is 2026-12-28 to 2027-01-03 and the week of 2027-01-04 below it is active

#### Scenario: Same columns in every week
- **WHEN** the Planner is opened 1280 px wide with an active and a compact week
- **THEN** each day column of the compact week has the same left edge and width as that day in the active week

### Requirement: Week list on a phone
Below 1100 px each week SHALL be its header above its days, with the days stacked in a column. In the active week each day SHALL show its header and full tiles. In a compact week each day SHALL take one line: its weekday and date, then its compact tiles side by side. The Planner SHALL be usable from 360 px without horizontal scrolling, every workout dated today or later movable through its dialog.

#### Scenario: Phone viewport
- **WHEN** the Planner is opened 390 px wide
- **THEN** each week shows its header above its seven stacked days, the active week with full tiles and the others one line per day, and nothing scrolls horizontally

#### Scenario: Desktop columns
- **WHEN** the Planner is opened at least 1100 px wide
- **THEN** each week's seven days are side by side right of its header

### Requirement: Active week
Exactly one week of the list SHALL be active. Pressing a compact week's header (all of its area) SHALL make that week active and the previous one compact, and put it in the URL without a history entry. The header SHALL be operable by keyboard and announce whether it is expanded. In the active week only the pickers and Push are pressable; its header changes nothing and shows no pointer cursor.

#### Scenario: Activate next week
- **WHEN** the current week is active and the user presses the header of next week
- **THEN** next week is shown in full, the current week is compact, and the URL names next week

#### Scenario: Keyboard
- **WHEN** the user focuses a compact week's header and presses Enter
- **THEN** that week becomes active and its header reports itself expanded

#### Scenario: Active header pressed
- **WHEN** the user presses the header of the active week
- **THEN** it stays active, nothing else changes and the header has no pointer cursor

### Requirement: Switching animation
Switching the active week SHALL animate the old week collapsing and the new one expanding together, in about 200 ms, without loading data first. The pressed header SHALL stay where it was on screen. When the expanded week does not fit below its header, the page SHALL scroll smoothly to bring as much of it into view as fits. With reduced motion requested the switch SHALL be immediate.

#### Scenario: Header stays in place
- **WHEN** the current week is active and the user presses the header of the week two rows below it
- **THEN** that header stays at the same height on screen while the current week collapses above it

#### Scenario: Reduced motion
- **WHEN** the browser requests reduced motion and the user switches the active week
- **THEN** the weeks change size without animation

### Requirement: Compact weeks
Every week but the active one SHALL be compact: its rows lower than the active week's, each day having the same fixed height, sized for two stacked tiles, and showing its day number and, per tile, stacked vertically, the sport color and icon with duration and load when present. Planned tiles SHALL keep their dashed outline and skipped ones their muted look. An activity tile SHALL link to its activity and a planned tile SHALL open its dialog. Compact tiles SHALL NOT be draggable.

#### Scenario: Compact day
- **WHEN** a compact week's Tuesday has a ride of 46 min with load 18 and a planned run of 30 min with load 25
- **THEN** that day shows a ride tile "46m 18" and a dashed run tile "30m 25", without names

#### Scenario: Compact day with more than two tiles
- **WHEN** a compact week's day has three activities
- **THEN** the day shows the two longest and a "+1" marker

#### Scenario: Compact tiles show time and load as separate parts
- **WHEN** a compact tile has a duration and a load
- **THEN** the load is set apart from the time by a divider and a muted colour

#### Scenario: Empty event lane
- **WHEN** a week has no events
- **THEN** its event lane shows a placeholder bar and no hint text

#### Scenario: Open from a compact week
- **WHEN** the user presses a planned tile in a compact week
- **THEN** the workout dialog opens for that workout

### Requirement: Compact week header
A compact week's header SHALL show its week number and dates, a line of totals set as groups with dividers (time, distance, load) and a time bar split by sport family. Up to the current week the totals SHALL be done time and distance and the load as a plain muted number, "done / planned" when the week has planned load. For later weeks they SHALL be planned time and load. A week with unpushed changes SHALL show a small marker.

#### Scenario: Past compact header
- **WHEN** week 51 has done 4 h 29 min, 67 km and load 162, of which ride is 2 h 54 min
- **THEN** its header shows "W51", "14-20 Dec", 4 h 29 min, 67 km and 162, and the ride part of the bar is 2 h 54 min of 4 h 29 min

#### Scenario: Future compact header
- **WHEN** week 2 plans 4 h with load 180 and has the focus "base"
- **THEN** its header shows 4 h 0 min and 180, and "base" in its top-right corner

#### Scenario: Header totals
- **WHEN** a past week has done 1 h and load 40 and no planned load
- **THEN** its totals read "1 h 0 min" and a plain muted "40"; with planned load 50 the load reads "40 / 50"

#### Scenario: Not pushed marker
- **WHEN** a compact week's state is `not_pushed`
- **THEN** its header shows the not-pushed marker, and a `pushed` or `empty` week shows none

### Requirement: Loading weeks
Later weeks SHALL load without limit as the user scrolls near the end of the list. Above the first week a "Load earlier weeks" control SHALL add the 4 weeks before it, keeping the weeks already on screen in place.

#### Scenario: Scroll down
- **WHEN** the user scrolls to the last loaded week
- **THEN** the following weeks are added below it

#### Scenario: Load earlier weeks
- **WHEN** the first row is 2026-12-14 and the user presses "Load earlier weeks"
- **THEN** the weeks of 2026-11-16 to 2026-12-07 are added above, and the week of 2026-12-14 stays at the same height on screen

### Requirement: Week plan in the week header
In the active week's header, the focus SHALL be picked from a custom dropdown picker and the target time from one field with minus and plus, in 30-minute steps from 0 to 20 h (0 reads "Not set" and means no target), and an always visible clear action that does nothing when no target is set. Both SHALL be keyboard accessible, never clipped, and save at once. The dropdown SHALL close on Escape or Tab without saving. There SHALL be no note field. Plans of past weeks SHALL stay editable.

#### Scenario: Picker options
- **WHEN** the user opens the focus picker
- **THEN** it offers None, Base, Build, Peak, Taper, Race, Recovery and Transition

#### Scenario: Stored focus outside the list
- **WHEN** the stored focus is "Camp week"
- **THEN** the picker shows it and lists it among the options

#### Scenario: Edit the focus
- **WHEN** the user opens the focus picker and picks "Base"
- **THEN** the header shows "Base" and keeps it after a reload

#### Scenario: Clear the focus
- **WHEN** the user picks "None"
- **THEN** the focus is cleared

#### Scenario: Cancel an edit
- **WHEN** the user opens the focus picker and presses Escape
- **THEN** the picker closes, the old focus is shown and nothing is saved

#### Scenario: Target in 30-minute steps
- **WHEN** the target is 5 h and the user presses plus twice
- **THEN** the week plan is saved with 19800 s, then 21600 s, and the target reads "6 h"

#### Scenario: Clear and bounds
- **WHEN** the target is 20 h, or not set
- **THEN** plus is disabled at 20 h and minus at 0, the clear action is shown in both cases, saves no target at 20 h and does nothing when none is set

### Requirement: Focus chip
A week's focus, when set, SHALL be a small chip in the top-right corner of its header, in compact and active weeks alike, in a colour of its own per focus (Base, Build, Peak, Taper, Race, Recovery, Transition); any other value SHALL be neutral.

#### Scenario: Focus chip colour
- **WHEN** a week's focus is "Peak", compact or active, or "Camp week"
- **THEN** the chip is in the top-right corner in the Peak colour, or neutral for "Camp week"

### Requirement: Event ribbons
Each event SHALL be shown on every week it overlaps as a ribbon over the days it covers in that week, named, with "A", "B" or "C" before a race's name, in its event color: race A, B and C each in its own shade, and trip, camp, illness and other in their own colors. Overlapping events SHALL share one line as semi-transparent ribbons, the shortest drawn on top (equal length: races first).

#### Scenario: Camp across weeks
- **WHEN** a camp "Livigno" runs from Saturday 2026-12-19 to Tuesday 2026-12-22
- **THEN** week 51 shows a camp ribbon over Saturday and Sunday and week 52 one over Monday and Tuesday, both named "Livigno"

#### Scenario: Race over a trip
- **WHEN** a trip covers 2027-06-21..2027-06-27 and a B race "Dycha" covers 2027-06-27
- **THEN** that week shows one line with a trip ribbon over all seven days and the race ribbon "B · Dycha" over Sunday on top of it, in the race B color

### Requirement: Ribbon layout
From 1100 px a ribbon SHALL be horizontal, in a single-line event lane above the week's days that every week has. Each day not covered by a ribbon SHALL show a grey placeholder, also in weeks with events. Dragging a range SHALL show one outline around it. Below 1100 px a ribbon SHALL be a vertical bar on the left edge of the covered days, with the name on the first covered day.

#### Scenario: Desktop ribbon
- **WHEN** the Planner is opened 1280 px wide and a trip covers Wednesday to Friday
- **THEN** a horizontal ribbon in the trip color spans the Wednesday to Friday columns above the days

#### Scenario: Overlapping events share a line
- **WHEN** three events overlap in one week
- **THEN** they are drawn in one line, the longest first and the shortest last, on top

#### Scenario: Placeholder on days without an event
- **WHEN** a trip covers Tuesday and Wednesday
- **THEN** the other five days of the lane keep the grey placeholder

#### Scenario: Range outline
- **WHEN** the user drags along the lane from Monday to Wednesday
- **THEN** one outline surrounds the three days

#### Scenario: Phone ribbon
- **WHEN** the Planner is opened 390 px wide and a trip covers Wednesday to Friday
- **THEN** those three days show a bar in the trip color on their left edge, with the trip's name on Wednesday

### Requirement: Adding and editing events
From 1100 px, clicking or dragging along a week's event lane SHALL open the event dialog with that date range; below 1100 px, pressing a day's weekday and date SHALL open it for that day. Pressing a ribbon edits its event. The dialog SHALL hold type, priority (races only, its space always kept), date range, name and note, and Delete after a confirming press. Its date picker SHALL look like the workout dialog's, without Clear. Saved changes SHALL show without a page reload.

#### Scenario: Date picker above the name
- **WHEN** the event dialog opens
- **THEN** the date picker sits above the name and its calendar has no Clear action

#### Scenario: Create by dragging
- **WHEN** the user drags along the event lane of a week from Monday to Wednesday and saves a trip "Bieszczady"
- **THEN** that week shows a trip ribbon "Bieszczady" over Monday to Wednesday without a page reload

#### Scenario: Create on one day
- **WHEN** the user clicks the event lane over Saturday, picks race, priority B and name "Dycha" and saves
- **THEN** a ribbon "B · Dycha" is shown over Saturday in the race B color

#### Scenario: Create over an existing event
- **WHEN** a trip covers a week and the user presses its ribbon over Monday and drags to Thursday
- **THEN** the event dialog opens with Monday to Thursday and the trip is not opened

#### Scenario: Press a ribbon without moving edits it
- **WHEN** the user presses and releases a ribbon without moving
- **THEN** that event opens for editing

#### Scenario: Create on a phone
- **WHEN** the Planner is opened 390 px wide and the user presses "Thu 24 Dec"
- **THEN** the event dialog opens with the range 2026-12-24 to 2026-12-24

#### Scenario: Edit and delete
- **WHEN** the user presses the ribbon of "Bieszczady", presses Delete and confirms
- **THEN** its ribbon is no longer shown

### Requirement: Plan match on the week tile
A week tile of an activity fulfilling a workout SHALL show its plan match score as "n%" right after the tick, prefixed with "~" when approximate, and nothing when it has no score.

#### Scenario: Paired score
- **WHEN** a ride fulfils "4x8 threshold" with a paired score of 92
- **THEN** its tile shows the tick, "92%" and "4x8 threshold"

#### Scenario: Approximate score
- **WHEN** a run fulfils a workout with an approximate score of 87
- **THEN** its tile shows "~87%" after the tick

#### Scenario: No score
- **WHEN** a padel session fulfils a workout without steps
- **THEN** its tile shows the tick and the workout name without a percentage
