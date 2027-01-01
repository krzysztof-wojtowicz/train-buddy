# workout-editor Specification

## Purpose

The workout dialog opened from the Planner: date, sport, name and note, the step builder with its profile and estimate, and read-only past workouts.

## Requirements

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

### Requirement: Past workouts read-only
A planned workout dated before today SHALL open its dialog read-only: values and steps shown (Preview of a past workout) without edit fields, and Delete offered. Only its note SHALL be editable, with "Save note". It SHALL NOT be draggable.

#### Scenario: Open a skipped workout
- **WHEN** the user opens a skipped workout with steps from Monday, today being Wednesday
- **THEN** the dialog shows its values and step summaries read-only with Delete, Close and "Save note" only

#### Scenario: Note of a skipped workout
- **WHEN** the user writes "Too tired" in the note of a skipped workout and presses "Save note"
- **THEN** the note is stored, and the workout is still skipped on its day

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
The step builder SHALL show each step as a collapsed block: a bar in its type's color on the left, the type in the primary text color, then its length and target muted. A repeat SHALL be a framed block with its count in a header band and its steps indented below. Move up, move down and remove (×) SHALL always be on the right, and field units inside the fields, muted. Only one block SHALL be expanded at a time.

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

#### Scenario: Expand one row
- **WHEN** a warm-up block is expanded and the user presses the interval block
- **THEN** the interval block is expanded and the warm-up block collapses

#### Scenario: Remove a step
- **WHEN** the user removes the rest step from an expanded block
- **THEN** it is gone from the list and the estimate updates

#### Scenario: Steady step type
- **WHEN** the user expands a block
- **THEN** the type toggle offers Warm up, Interval, Rest, Cool down and Other, and no "Steady"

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
Between the "Steps" heading and the step list the dialog SHALL show a profile bar: one segment per expanded step, its width proportional to duration. Warm-ups SHALL be blue, cool-downs green, rests and other steps grey. Intervals SHALL take the color and height of their intensity's zone, higher zones taller and warmer; other steps' heights follow their intensity. Segments without duration or intensity SHALL be drawn minimal. Activity profiles SHALL be drawn the same way.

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
- **WHEN** the workout is one continuous interval at power zone 2
- **THEN** its segment is drawn in the zone 2 color at the zone 2 height

#### Scenario: Easy run as one warm-up
- **WHEN** the workout has one warm-up at heart-rate zone 2
- **THEN** its segment is blue at the zone 2 height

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

### Requirement: Preview of a past workout
The read-only dialog SHALL show the sport icon and name, the date, the status, duration and load as figures, the workout profile, the steps as blocks in their step color with length and target, repeats grouped with their count, and the note. Parts without a value SHALL be left out.

#### Scenario: Skipped intervals
- **WHEN** a skipped run of a warm-up, 5 times (1 km, 2 min rest) and a cool-down is opened
- **THEN** the dialog shows "Skipped", duration, load, the profile, and a block "5x", the sign directly beside the number, holding the interval and the rest

#### Scenario: Without steps
- **WHEN** a skipped padel session without steps is opened
- **THEN** the dialog shows sport, date, status and note, without an empty profile

### Requirement: Workout dialog on a phone
On a phone the workout dialog SHALL keep one size while steps are added, opened, changed or moved. An open step SHALL show type, length and target on rows of their own, paired values side by side, and the buttons to move and remove a step SHALL be at least 44 px high. A step that is opened or moved SHALL stay in view.

#### Scenario: Edit a step in a repeat
- **WHEN** the user opens an interval inside a repeat on a 402 px viewport and picks a heart-rate range
- **THEN** type, length and both range fields are fully visible without horizontal scrolling

#### Scenario: Move a step into a repeat
- **WHEN** the user moves a step down into a repeat
- **THEN** the dialog keeps its width and height and the moved step is visible

#### Scenario: Long sport name
- **WHEN** the chosen sport is the one with the longest name
- **THEN** date and sport still share one row in equal halves, the name shortened with an ellipsis
