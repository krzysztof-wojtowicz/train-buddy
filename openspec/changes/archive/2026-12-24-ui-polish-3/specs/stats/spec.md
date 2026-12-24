## MODIFIED Requirements

### Requirement: Stats screen range
The Stats screen SHALL load for a page-wide range chosen in the header: 30 days (default), 90 days, 1 year, or a custom range from a date range picker, ending today for the presets. Every section SHALL cover the weeks overlapping the range. Changing the range SHALL reload every section.

#### Scenario: Default range
- **WHEN** Stats is opened on 2026-12-23
- **THEN** the sections cover the weeks overlapping 2026-11-24 to 2026-12-23

#### Scenario: Pick 90 days
- **WHEN** the user picks 90 days on 2026-12-23
- **THEN** all sections reload for the weeks overlapping 2026-09-25 to 2026-12-23

#### Scenario: Pick one year
- **WHEN** the user picks 1 year
- **THEN** all sections reload for the weeks overlapping the last 365 days

#### Scenario: Custom range
- **WHEN** the user picks 2026-06-01 to 2026-08-31 in the range picker
- **THEN** all sections cover the weeks overlapping that range

### Requirement: Weekly volume chart
A Weekly volume card SHALL show one stacked bar per week in the range, oldest left, with one segment per sport group in the group colors, and each week's start date on the x axis under its bar (rotated vertical when space is short). A toggle SHALL switch the value between Time (default), Distance and Load. Bar heights SHALL transition on a change, a range change SHALL zoom the bars, and hovering a bar SHALL show its week's date and values in a centered summary strip.

#### Scenario: Toggle distance
- **WHEN** the user picks Distance
- **THEN** the bars show kilometres per group and groups without distance have no segment

#### Scenario: Week details on hover
- **WHEN** the user hovers the bar of the week of 2026-12-14
- **THEN** a tooltip shows "14 Dec" and each group's value for that week

#### Scenario: Dates on the axis
- **WHEN** the chart shows 12 weeks
- **THEN** each bar has its week's start date as an axis label under it, and the 52 bars of a 1-year range keep readable rotated labels without overlapping

#### Scenario: Centered hover summary
- **WHEN** a week is hovered
- **THEN** the date and the per-group values in the summary strip are vertically centered in it

#### Scenario: Weekly volume zooms
- **WHEN** the range changes from 90 days to 1 year
- **THEN** the bar of a week in both ranges keeps its element and its position and width change over the animation instead of switching

### Requirement: Weekly table
A Weekly table SHALL list the weeks newest first with week number, start date, time, sessions, average feel and plan compliance, and always the zone columns Z1 to Z7. A group toggle (All, then the groups with time in the range) SHALL choose the group whose time, share, distance, ascent and zone times are shown, and on the phone layout the Time value. Pressing a row SHALL open the Planner at that week.

#### Scenario: Pick a group
- **WHEN** the user picks "All run"
- **THEN** the group columns show each week's running time, share, distance, ascent and zone times

#### Scenario: Open the week in the Planner
- **WHEN** the user presses the row of the week of 2026-12-14
- **THEN** the Planner opens at `/planner?week=2026-12-14`

#### Scenario: Compliance colors
- **WHEN** weeks have 95%, 80% and 50% of planned time done
- **THEN** their compliance is in the success, warning and danger color respectively, and a week without plan shows a dash

#### Scenario: Always seven zones
- **WHEN** the picked group has time only in zones 1 and 2
- **THEN** the table still has the columns Z1 to Z7

#### Scenario: Phone time of the picked group
- **WHEN** the table is shown on a 390 px viewport with "All run" picked for a week with 1 h of running and 2 h in total
- **THEN** the row's Time shows 1:00

### Requirement: Smooth range change on Stats
After the first load, changing the Stats range SHALL keep every section showing its current content until the new data arrives, then animate every section to the new data in under 400 ms, as "Data changes animate in place" describes: threshold trend lines and weekly volume bars zoom along the x axis like the Dashboard and Health charts, and sport split segments and weekly table values tween. No section SHALL jump when its animation ends. Under reduced motion the update SHALL be immediate.

#### Scenario: No flash on range change
- **WHEN** Stats shows 30 days and the user picks 1 year
- **THEN** the sections keep their 30-day content, without placeholders, until the 1-year data arrives and then show it

#### Scenario: Charts animate
- **WHEN** the 1-year data has arrived after a switch from 30 days
- **THEN** the threshold trend lines and the weekly volume bars animate to the new range

#### Scenario: Threshold charts zoom
- **WHEN** the 1-year data has arrived after a switch from 30 days
- **THEN** a threshold card present in both ranges keeps its chart, which zooms to the new window

#### Scenario: Every section animates
- **WHEN** the 1-year data has arrived after a switch from 30 days
- **THEN** the threshold charts' y axes, the sport split bar segments and the weekly table values also move to their new values over the animation instead of switching at once

#### Scenario: Reduced motion on Stats
- **WHEN** the user prefers reduced motion and picks another range
- **THEN** the sections show the new range without animation
