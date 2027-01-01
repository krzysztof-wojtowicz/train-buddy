# planner Specification

## Purpose

The Planner screen: plan a Monday-Sunday week, compare plan with done, see projected form, and push the week to intervals.icu. The workout dialog is specified in workout-editor.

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

### Requirement: Activity tiles in the week
In the active week each activity SHALL be a tile with sport icon and name, a small profile of the activity (activity-segments / Activity profile), time and distance on one line, and load (muted), RPE as "n/10" and the feel face on the next, each value only when present. A week tile SHALL link to the activity's detail. The Activities list and Last activity have their own layout (activity-log / Activity tiles).

#### Scenario: Tile of a run
- **WHEN** a day of the active week has a run of 3720 s, 12.1 km, load 64, RPE 7 and feel 4
- **THEN** its tile shows 62 min and 12.1 km on one line and 64, 7/10 and the feel 4 face on the next, and opens the run's detail

#### Scenario: Tile without feedback
- **WHEN** an indoor ride has no distance, RPE or feel
- **THEN** its tile shows moving time and, on the next line, load only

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

### Requirement: Order within a day
A dropped workout SHALL keep the position among the day's planned tiles where it was dropped, also when dropped within its own day, and that order SHALL persist.

#### Scenario: Drop above another workout
- **WHEN** Saturday has the planned workouts "Easy run" then "Strength", and the user drops "Intervals" from Thursday above "Easy run"
- **THEN** Saturday shows "Intervals", "Easy run", "Strength" in that order, also after a reload

#### Scenario: Reorder within a day
- **WHEN** Saturday has "Easy run" then "Strength", and the user drags "Strength" above "Easy run"
- **THEN** Saturday shows "Strength" then "Easy run", also after a reload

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
The Planner SHALL show a vertical list of Monday-Sunday weeks. From 1100 px each week SHALL be a row with its week header on the left and its seven days as equal columns across the remaining width, the same in every week. It SHALL open with the active week, by default the current one, at the top and later weeks after it. The active week SHALL be in the URL. Today SHALL be highlighted.

#### Scenario: Opens on the current week
- **WHEN** the user opens the Planner on Wednesday 2026-12-23
- **THEN** the first row is 2026-12-21 to 2026-12-27 and is active, later weeks follow, and 23 Dec is highlighted

#### Scenario: Deep link to a week
- **WHEN** the user reloads on the URL of the active week of 2027-01-04
- **THEN** the first row is the week of 2027-01-04 and it is active

#### Scenario: Same columns in every week
- **WHEN** the Planner is opened 1280 px wide with an active and a compact week
- **THEN** each day column of the compact week has the same left edge and width as that day in the active week

### Requirement: Week list on a phone
Below 1100 px each week SHALL be its header above its days, with the days stacked in a column. In the active week each day SHALL show its header and full tiles. In a compact week each day SHALL take one line: its weekday and date, its compact tiles side by side, then its check-in circles, which move below the tiles only when they do not fit beside them. The Planner SHALL be usable from 360 px without horizontal scrolling, every workout dated today or later movable through its dialog.

#### Scenario: Phone viewport
- **WHEN** the Planner is opened 390 px wide
- **THEN** each week shows its header above its seven stacked days, the active week with full tiles and the others one line per day, and nothing scrolls horizontally

#### Scenario: Desktop columns
- **WHEN** the Planner is opened at least 1100 px wide
- **THEN** each week's seven days are side by side right of its header

#### Scenario: Empty days take little room
- **WHEN** a compact week with one workout is shown on an 874 x 402 px viewport
- **THEN** each day without tiles is one text line high, and the day with the workout only as high as its tile

#### Scenario: Circles on a narrow phone
- **WHEN** a compact day with two tiles and a check-in is shown 360 px wide
- **THEN** all four circles are fully visible and nothing scrolls horizontally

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
From 1100 px, switching the active week SHALL animate the old week collapsing and the new one expanding together, in about 200 ms; below that the sizes SHALL change at once. The pressed header SHALL stay where it was on screen. When the expanded week does not fit below its header, the page SHALL scroll smoothly, once, to bring as much of it into view as fits, its header at least 16 px below the top edge. With reduced motion requested the switch SHALL be immediate.

#### Scenario: Header stays in place
- **WHEN** the current week is active and the user presses the header of the week two rows below it
- **THEN** that header stays at the same height on screen while the current week collapses above it

#### Scenario: Reduced motion
- **WHEN** the browser requests reduced motion and the user switches the active week
- **THEN** the weeks change size without animation

#### Scenario: One movement on a phone
- **WHEN** the user switches from an active week to the one below it on a 402 x 874 px viewport
- **THEN** the pressed header does not jump, and at most one scroll in one direction follows

#### Scenario: Header fully visible
- **WHEN** the page has scrolled to a newly active week taller than the screen
- **THEN** its header is fully visible, at least 16 px below the top edge

### Requirement: Compact weeks
Every week but the active one SHALL be compact: its rows lower than the active week's, each day from 1100 px having the same fixed height, sized for two stacked tiles, and showing its day number and, per tile, stacked vertically, the sport color and icon with duration and load when present. Planned tiles SHALL keep their dashed outline and skipped ones their muted look. An activity tile SHALL link to its activity and a planned tile SHALL open its dialog. Compact tiles SHALL NOT be draggable.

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
- **WHEN** the first row is 2026-12-21 and the user presses "Load earlier weeks"
- **THEN** the weeks of 2026-11-23 to 2026-12-14 are added above, and the week of 2026-12-21 stays at the same height on screen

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

### Requirement: Planner refresh on return
When the user returns to the Planner's window, the loaded weeks, events and season summary SHALL update in place to the stored state, keeping the active week and the scroll position and showing no placeholders. The refresh SHALL wait while a dialog is open or a workout is being dragged.

#### Scenario: Week planned by Claude
- **WHEN** Claude saves workouts for next week and the user returns to the open Planner
- **THEN** the workouts appear, and the active week and scroll position stay

#### Scenario: Dialog open
- **WHEN** the user returns to the window with the workout dialog open
- **THEN** the typed values stay, and the weeks update once the dialog is closed

#### Scenario: Refresh fails
- **WHEN** the refresh request fails
- **THEN** the weeks shown before stay and an error message appears

### Requirement: Planner placeholder
While the weeks load, the Planner SHALL show the summary bar, one full week and compact weeks below it as placeholders with the columns, header position and approximate heights the weeks will have at the current width.

#### Scenario: Desktop placeholder
- **WHEN** the Planner loads on a 1512 px viewport
- **THEN** each placeholder week has its header on the left and seven day columns with the same edges as the loaded weeks

#### Scenario: Phone placeholder
- **WHEN** the Planner loads on a 402 px viewport
- **THEN** each placeholder week has its header above its stacked days, and the first loaded week appears in the same place

### Requirement: Check-in on a day
Every day with a check-in, in the active and in compact weeks, SHALL show four small circles with the answers as digits, in the order energy, soreness, stress, mood. The color SHALL show how good the answer is, from red to purple: 5 is best for energy and mood, 1 for soreness and stress. A question without an answer SHALL be an empty outline. A day without a check-in SHALL show no circles. Pressing the circles SHALL show the names, the answers and the note.

#### Scenario: Answers as circles
- **WHEN** a day has energy 4, soreness 2, stress 1 and mood 5
- **THEN** it shows the circles 4, 2, 1, 5

#### Scenario: Color means good or bad
- **WHEN** a day has energy 5 and soreness 5
- **THEN** the energy circle has the best color and the soreness circle the worst

#### Scenario: Unanswered question
- **WHEN** a day has only energy 3 and mood 4
- **THEN** the second and third circles are empty outlines

#### Scenario: No check-in
- **WHEN** a day has no check-in
- **THEN** it shows no circles and is as high as before

#### Scenario: Details
- **WHEN** the user presses the circles of a day with the note "Slept badly"
- **THEN** the four names with their answers and the note are shown, and the week does not become active

#### Scenario: Compact week on a desktop
- **WHEN** a compact day with three activities and a check-in is shown on a 1512 px viewport
- **THEN** the day keeps its fixed height and nothing overlaps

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
