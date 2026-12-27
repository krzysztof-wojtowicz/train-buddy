# Spec Delta

## MODIFIED Requirements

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
