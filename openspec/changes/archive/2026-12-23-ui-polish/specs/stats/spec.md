## ADDED Requirements

### Requirement: Smooth range change on Stats
After the first load, changing the Stats range SHALL keep every section showing its current content until the new data arrives, then update in place: threshold trend lines SHALL animate to the new dates and weekly volume bars to their new heights in under 400 ms, as the Dashboard's animated range change does. Under reduced motion the update SHALL be immediate.

#### Scenario: No flash on range change
- **WHEN** Stats shows 12 weeks and the user picks 1 year
- **THEN** the sections keep their 12-week content, without placeholders, until the 1-year data arrives and then show it

#### Scenario: Charts animate
- **WHEN** the 1-year data has arrived after a switch from 12 weeks
- **THEN** the threshold trend lines and the weekly volume bars animate to the new range

#### Scenario: Reduced motion on Stats
- **WHEN** the user prefers reduced motion and picks another range
- **THEN** the sections show the new range without animation

### Requirement: Weekly table header alignment
Each Weekly table column header SHALL share its column's alignment: numeric columns right-aligned with their values, text columns left-aligned, all headers on one baseline.

#### Scenario: Header alignment
- **WHEN** the table is shown on a 1280 px viewport
- **THEN** every numeric column's header is right-aligned like its values and the week header is left-aligned

## MODIFIED Requirements

### Requirement: Stats loading and empty states
The Stats sections SHALL show skeleton placeholders until their data first arrives; later range changes keep the shown content while loading. A range without activities SHALL show "No training in this range" instead of the sections, with the range control still shown.

#### Scenario: Loading
- **WHEN** Stats is opened and the requests have not resolved
- **THEN** each section shows placeholders in its shape

#### Scenario: Empty range
- **WHEN** the chosen range holds no activities
- **THEN** "No training in this range" is shown and the range can be changed

### Requirement: Sport split
A Sport split card SHALL list the sport groups with time in the range, highest first, each with its color marker, share of total time in percent, time, distance (when any) and session count, and a horizontal bar of the shares in the group colors. Each row SHALL read like the Dashboard week card's sport rows: the group label as the primary text, time as the main figure, and share, distance and sessions as smaller muted values.

#### Scenario: Two groups
- **WHEN** the range has 30 h of riding and 15 h of running
- **THEN** "All ride" shows 67% and 30 h, "All run" 33% and 15 h, and the bar has segments of 67% and 33%

#### Scenario: Group without distance
- **WHEN** a group has only strength sessions
- **THEN** its row shows time and sessions and no distance

#### Scenario: Row hierarchy
- **WHEN** the "All run" row is shown
- **THEN** its label and time are in the primary text style, and its share, distance and sessions are smaller and muted

### Requirement: Weekly volume chart
A Weekly volume card SHALL show one stacked bar per week in the range, oldest left, with one segment per sport group in the group colors, and each week's start date on the x axis under its bar (rotated vertical when space is short). A toggle SHALL switch the value between Time (default), Distance and Load. Hovering or tapping a bar SHALL show that week's date and per-group values in a summary strip whose text is vertically centered.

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
