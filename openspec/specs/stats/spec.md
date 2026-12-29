# stats Specification

## Purpose

Training statistics over weeks and months: volume per sport, time in heart-rate zones, plan compliance and a heatmap of training days, to support analysis beyond the current week.

## Requirements

### Requirement: Weekly stats API
`GET /stats/weeks?from&to` SHALL return every Monday week overlapping the range, newest first. Each week SHALL have moving time, sessions, distance, ascent, load and average feel and RPE (none without feedback). It SHALL also have one entry per sport group with time, sessions, distance, ascent, load and seconds per heart-rate zone. Hidden activities SHALL be left out.

#### Scenario: Week with two groups
- **WHEN** a week has a 60 min run with 10 km and 120 m ascent and a 90 min ride with 40 km
- **THEN** it shows 2:30, 2 sessions and 50 km, and has an "all_run" entry of 60 min and an "all_ride" entry of 90 min

#### Scenario: Empty week inside the range
- **WHEN** a week in the range has no activities
- **THEN** it is returned with zero totals and no groups

#### Scenario: Hidden activity
- **WHEN** a hidden run lies in the range
- **THEN** it counts in no total

#### Scenario: Range too long
- **WHEN** the range spans more than 104 weeks or ends before it starts
- **THEN** the response is 422 with a detail message

### Requirement: Zone times per week
A group's zone seconds SHALL be the sum, per zone number, of the heart-rate zone times the source reports for its activities. Activities without zone times SHALL add nothing. The list SHALL be as long as the most zones any of them reports.

#### Scenario: Zones summed
- **WHEN** two runs of a week report zone 2 times of 1200 s and 900 s
- **THEN** the "all_run" entry has 2100 s in zone 2

#### Scenario: Activity without zones
- **WHEN** a strength session has no zone times
- **THEN** its group's zone list is empty and its time still counts

### Requirement: Plan compliance per week
Each week SHALL report its planned workouts up to and including today, how many of them were done (done or modified), and planned against done time of those workouts. A week without planned workouts SHALL report no compliance.

#### Scenario: Week mostly done
- **WHEN** a past week had 6 planned workouts, 5 done, planned 6:00 and done 5:30
- **THEN** it reports 5 of 6 and 92% of planned time

#### Scenario: Future workouts not counted
- **WHEN** the current week has 2 workouts before today, both done, and 3 after today
- **THEN** it reports 2 of 2

### Requirement: Stats screen range
The Stats screen SHALL load for a page-wide range chosen in the header: 7 days (default), 90 days, 1 year, or a custom range from a date range picker, ending today for the presets. Every section but the training heatmap and the daily volume SHALL cover the weeks overlapping the range. Changing the range SHALL reload those sections.

#### Scenario: Default range
- **WHEN** Stats is opened on 2026-12-23
- **THEN** the sections cover the weeks overlapping 2026-12-17 to 2026-12-23

#### Scenario: Pick 90 days
- **WHEN** the user picks 90 days on 2026-12-23
- **THEN** all sections reload for the weeks overlapping 2026-09-25 to 2026-12-23

#### Scenario: Pick one year
- **WHEN** the user picks 1 year
- **THEN** all sections reload for the weeks overlapping the last 365 days

#### Scenario: Custom range
- **WHEN** the user picks 2026-06-01 to 2026-08-31 in the range picker
- **THEN** all sections cover the weeks overlapping that range

### Requirement: Sport split
A Sport split card SHALL list the sport groups with time in the range, highest first, and a horizontal bar of their shares in the group colors. Each row SHALL read like the Dashboard week card's sport rows: color marker and label, time as the main figure, and share of total time in percent, distance (when any) and session count as smaller muted values. Each value SHALL stay together with its unit, with clearly more space between values than inside one.

#### Scenario: Two groups
- **WHEN** the range has 30 h of riding and 15 h of running
- **THEN** "All ride" shows 67% and 30 h, "All run" 33% and 15 h, and the bar has segments of 67% and 33%

#### Scenario: Group without distance
- **WHEN** a group has only strength sessions
- **THEN** its row shows time and sessions and no distance

#### Scenario: Row hierarchy
- **WHEN** the "All run" row is shown
- **THEN** its label and time are in the primary text style, and its share, distance and sessions are smaller and muted

#### Scenario: Values grouped with their units
- **WHEN** the "All run" row shows 33%, 30 km and 5 sessions
- **THEN** each of "33%", "30 km" and "5 sessions" is one unbreakable group, and the groups are separated from each other

### Requirement: Weekly volume chart
For ranges over 7 days a Weekly volume card SHALL show one stacked bar per week in the range, oldest left, with one segment per sport group in the group colors, and start dates on the x axis under their bars, as many as fit (rotated vertical when space is short). A toggle SHALL switch the value between Time (default), Distance and Load. Bar heights SHALL transition on a change, a range change SHALL zoom the bars, and hovering a bar SHALL show its week's date and values in a centered strip.

#### Scenario: Toggle distance
- **WHEN** the user picks Distance
- **THEN** the bars show kilometres per group and groups without distance have no segment

#### Scenario: Week details on hover
- **WHEN** the user hovers the bar of the week of 2026-12-14
- **THEN** a tooltip shows "14 Dec" and each group's value for that week

#### Scenario: Dates on the axis
- **WHEN** the chart shows 12 weeks
- **THEN** each bar has its week's start date as an axis label under it, and the 52 bars of a 1-year range keep readable labels, evenly spaced and never overlapping, on a 402 px viewport too

#### Scenario: Centered hover summary
- **WHEN** a week is hovered
- **THEN** the date and the per-group values in the summary strip are vertically centered in it

#### Scenario: Weekly volume zooms
- **WHEN** the range changes from 90 days to 1 year
- **THEN** the bar of a week in both ranges keeps its element and its position and width change over the animation instead of switching

### Requirement: Weekly table
A Weekly table SHALL list the weeks newest first with week number, start date, sessions (column "Units"), average feel, planned workouts done ("4/5", without a percentage), and always the zone columns Z1 to Z7. A group toggle (All, All run, All ride, the other groups with time in the range, Other last) SHALL choose the group whose time (the only time column), share, distance, ascent and zone times are shown, on the phone layout too. Pressing a row SHALL open the Planner at that week.

#### Scenario: Pick a group
- **WHEN** the user picks "All run"
- **THEN** the group columns show each week's running time, share, distance, ascent and zone times

#### Scenario: Group order
- **WHEN** the range has time in Other, Padel, All ride and All run, Other having the most
- **THEN** the toggle reads All, All run, All ride, Padel, Other

#### Scenario: Open the week in the Planner
- **WHEN** the user presses the row of the week of 2026-12-14
- **THEN** the Planner opens at `/planner?week=2026-12-14`

#### Scenario: Compliance colors
- **WHEN** weeks have 19 of 20, 4 of 5 and 1 of 2 planned workouts done
- **THEN** their plan values "19/20", "4/5" and "1/2" are in the success, warning and danger color respectively, and a week without plan shows a dash

#### Scenario: Always seven zones
- **WHEN** the picked group has time only in zones 1 and 2
- **THEN** the table still has the columns Z1 to Z7

#### Scenario: Phone time of the picked group
- **WHEN** the table is shown on a 390 px viewport with "All run" picked for a week with 1 h of running and 2 h in total
- **THEN** the row's Time shows 1:00

#### Scenario: One time column
- **WHEN** the group is All
- **THEN** the table has one Time column, with the total time of each week

#### Scenario: Many groups on a phone
- **WHEN** the range has 8 groups and the card is narrower than 700 px
- **THEN** the group is chosen from an option list showing the current group, and the page does not scroll horizontally

#### Scenario: Many groups on a desktop
- **WHEN** the same range is shown on a 1512 px viewport
- **THEN** the groups are a toggle inside the card

### Requirement: Zone heat cells
On viewports at least 768 px wide, each zone column SHALL show the time as h:mm:ss with a background in that zone's color whose strength grows with the value relative to the column's maximum in the range, and the gap between the Ascent column and the first zone column SHALL be larger than between other columns. Below 768 px the zone columns SHALL be replaced by one stacked bar per row of the zone shares in the zone colors.

#### Scenario: Strongest cell
- **WHEN** the week of 2026-12-14 has the most zone 2 time in the range
- **THEN** its zone 2 cell has the strongest zone 2 tint of the column

#### Scenario: Phone rows
- **WHEN** the table is shown on a 390 px viewport
- **THEN** each row shows week, time and a zone share bar, without horizontal scrolling

#### Scenario: Seconds in zone cells
- **WHEN** a week has 1 h 5 min 9 s in zone 2
- **THEN** its zone 2 cell shows "1:05:09"

#### Scenario: Gap before the zones
- **WHEN** the table is shown on a 1280 px viewport
- **THEN** the space between the Ascent and Z1 columns is larger than between Dist and Ascent

### Requirement: Stats loading and empty states
The Stats sections SHALL show skeleton placeholders until their data first arrives; later range changes keep the shown content while loading. A range without activities SHALL show "No training in this range" instead of the range sections, with the range control and the training heatmap still shown.

#### Scenario: Loading
- **WHEN** Stats is opened and the requests have not resolved
- **THEN** each section shows placeholders in its shape

#### Scenario: Empty range
- **WHEN** the chosen range holds no activities
- **THEN** "No training in this range" is shown and the range can be changed

### Requirement: Weekly table layout
Each Weekly table header SHALL share its column's alignment: numeric columns right, text columns left, all headers on one baseline. All zone cells SHALL have one width, at least that of "0:00:00" with its padding, so no value extends past its tinted cell. The Week, Units and Plan columns SHALL only be as wide as their content needs. From a 1280 px viewport the table SHALL fit without horizontal scrolling.

#### Scenario: Header alignment
- **WHEN** the table is shown on a 1280 px viewport
- **THEN** every numeric column's header is right-aligned like its values and the week header is left-aligned

#### Scenario: Same badge size
- **WHEN** the table is shown on a 1280 px viewport
- **THEN** the tinted cells Z1 to Z7 have the same width and height

#### Scenario: Longest time fits
- **WHEN** a week has 12 h 34 min 56 s in zone 2
- **THEN** "12:34:56" is inside its tinted cell

#### Scenario: Table fits
- **WHEN** Stats is opened on a 1280 px viewport
- **THEN** the weekly table does not scroll horizontally

### Requirement: Smooth group change in the weekly table
Changing the Weekly table group toggle SHALL animate the group columns to the new group's values: numbers tween to their new values and zone cell tints transition to their new strength, in under 400 ms, as "Data changes animate in place" describes. Under reduced motion the change SHALL be immediate.

#### Scenario: Pick a group smoothly
- **WHEN** the table shows All and the user picks "All run"
- **THEN** the time, share, distance, ascent and zone values move to the running values within 400 ms and the zone tints fade to their new strength

#### Scenario: Reduced motion on group change
- **WHEN** the user prefers reduced motion and picks another group
- **THEN** the new values are shown at once

### Requirement: Training heatmap
Stats SHALL show a Training days card with one square per day of the current week and the 52 weeks before it, whatever range is chosen: a column per week, oldest left, and a row per weekday from Monday. A square SHALL be colored by the total moving time of its day in five steps: none, up to 45 min, up to 90 min, up to 150 min and more. Month labels, weekday labels and a "Less" to "More" key SHALL be shown.

#### Scenario: Square strength
- **WHEN** days have 0, 30, 90, 91 and 200 minutes of moving time
- **THEN** their squares have steps 0, 1, 2, 3 and 4, each stronger than the one before

#### Scenario: Independent of the range
- **WHEN** the user picks 90 days
- **THEN** the heatmap still shows 53 weeks and is not loaded again

#### Scenario: Current week
- **WHEN** today is Wednesday
- **THEN** the last column has squares for Monday to Wednesday only

#### Scenario: Several activities on a day
- **WHEN** a day has a run of 40 min and a ride of 60 min
- **THEN** its square counts 100 min

### Requirement: Heatmap details and links
The Training days card SHALL show the number of active days and the total time of the shown weeks. Hovering a square SHALL show its date and time in place of these totals. Pressing a week SHALL open the Planner at that week; each week SHALL be one link with an accessible name of its start date and total time.

#### Scenario: Hover a day
- **WHEN** the user hovers 16 December with 1 h 20 min
- **THEN** the card shows "Wed 16 Dec" and "1 h 20 min"

#### Scenario: Open a week from the heatmap
- **WHEN** the user presses a square of the week of 14 December
- **THEN** the Planner opens at `/planner?week=2026-12-14`

### Requirement: Heatmap on narrow screens
Where the 53 weeks do not fit, the heatmap SHALL scroll inside its card, starting at the current week, without widening the page. A failed request SHALL show "Could not load training days" in the card and leave the other sections working.

#### Scenario: Phone heatmap
- **WHEN** Stats is opened on a 390 px viewport
- **THEN** the newest weeks are visible, older ones are reached by scrolling the card, and the page does not scroll horizontally

#### Scenario: Heatmap unavailable
- **WHEN** the daily series request fails
- **THEN** the card shows "Could not load training days" and the other sections show their data

### Requirement: Smooth range change of the Stats sections
After the first load, changing the Stats range SHALL keep every range section showing its current content until the new data arrives, then animate each of them to the new data in under 400 ms, as "Data changes animate in place" describes: weekly volume bars zoom along the x axis like the Dashboard and Health charts, and sport split segments and weekly table values tween. No section SHALL jump when its animation ends. Under reduced motion the update SHALL be immediate.

#### Scenario: No flash on range change
- **WHEN** Stats shows 90 days and the user picks 1 year
- **THEN** the sections keep their 90-day content, without placeholders, until the 1-year data arrives and then show it

#### Scenario: Charts animate
- **WHEN** the 1-year data has arrived after a switch from 90 days
- **THEN** the weekly volume bars animate to the new range

#### Scenario: Every section animates
- **WHEN** the 1-year data has arrived after a switch from 90 days
- **THEN** the sport split bar segments and the weekly table values also move to their new values over the animation instead of switching at once

#### Scenario: Reduced motion on Stats
- **WHEN** the user prefers reduced motion and picks another range
- **THEN** the sections show the new range without animation

### Requirement: Daily stats API
`GET /stats/days?from&to` SHALL return every day of the range, oldest first, with one entry per sport group as in the weekly stats. Hidden activities SHALL be left out. A range over 31 days or ending before it starts SHALL be rejected with 422.

#### Scenario: Two sports on a day
- **WHEN** a day has a run and a ride
- **THEN** it holds an "all_run" and an "all_ride" entry

#### Scenario: Day without training
- **WHEN** a day has no activity
- **THEN** it is returned without groups

#### Scenario: Range too long
- **WHEN** the range spans 32 days
- **THEN** the response is 422 with a detail message

### Requirement: Volume by day for short ranges
For a range of at most 7 days the volume card SHALL be titled "Daily volume" and show one bar per day with its weekday and date, with the same toggle, colors and hover summary as the weekly bars.

#### Scenario: Seven days
- **WHEN** the range is 7 days
- **THEN** the card shows seven bars, one per day, days without training included

#### Scenario: Back to weeks
- **WHEN** the user then picks 90 days
- **THEN** the card is titled "Weekly volume" and shows one bar per week

### Requirement: Volume under a finger
Dragging a finger sideways over the volume chart SHALL show the details of the bar under it, as hovering does, without opening anything.

#### Scenario: Drag over the bars
- **WHEN** the user drags a finger from the bar of 7 December to the bar of 14 December
- **THEN** the summary strip changes to "14 Dec" with that week's values

### Requirement: Heatmap on a touch screen
On a touch screen a sideways drag anywhere on the heatmap SHALL scroll it and SHALL NOT pick a day.

#### Scenario: Scroll with a finger
- **WHEN** the user drags a finger sideways over the squares of the heatmap
- **THEN** it scrolls to other weeks and the totals stay shown
