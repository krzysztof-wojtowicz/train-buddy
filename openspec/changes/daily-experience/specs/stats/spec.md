# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

### Requirement: Weekly volume chart
For ranges over 7 days a Weekly volume card SHALL show one stacked bar per week in the range, oldest left, with one segment per sport group in the group colors, and each week's start date on the x axis under its bar (rotated vertical when space is short). A toggle SHALL switch the value between Time (default), Distance and Load. Bar heights SHALL transition on a change, a range change SHALL zoom the bars, and hovering a bar SHALL show its week's date and values in a centered strip.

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
