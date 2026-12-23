## ADDED Requirements

### Requirement: Smooth group change in the weekly table
Changing the Weekly table group toggle SHALL animate the group columns to the new group's values: numbers tween to their new values and zone cell tints transition to their new strength, in under 400 ms, as "Data changes animate in place" describes. Under reduced motion the change SHALL be immediate.

#### Scenario: Pick a group smoothly
- **WHEN** the table shows All and the user picks "All run"
- **THEN** the time, share, distance, ascent and zone values move to the running values within 400 ms and the zone tints fade to their new strength

#### Scenario: Reduced motion on group change
- **WHEN** the user prefers reduced motion and picks another group
- **THEN** the new values are shown at once

### Requirement: Sport split value grouping
In each Sport split row, the share, distance and session count SHALL each stay together with its unit or label ("67%", "30 km", "5 sessions"), with a clearly larger space or a separator between the values than inside one.

#### Scenario: Values grouped with their units
- **WHEN** the "All run" row shows 33%, 30 km and 5 sessions
- **THEN** each of "33%", "30 km" and "5 sessions" is one unbreakable group, and the groups are separated from each other

## MODIFIED Requirements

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

### Requirement: Smooth range change on Stats
After the first load, changing the Stats range SHALL keep every section showing its current content until the new data arrives, then animate every section to the new data in under 400 ms, as "Data changes animate in place" describes: threshold trend lines on both axes, sport split segments, weekly volume bars and weekly table values. No section SHALL jump when its animation ends. Under reduced motion the update SHALL be immediate.

#### Scenario: No flash on range change
- **WHEN** Stats shows 12 weeks and the user picks 1 year
- **THEN** the sections keep their 12-week content, without placeholders, until the 1-year data arrives and then show it

#### Scenario: Charts animate
- **WHEN** the 1-year data has arrived after a switch from 12 weeks
- **THEN** the threshold trend lines and the weekly volume bars animate to the new range

#### Scenario: Every section animates
- **WHEN** the 1-year data has arrived after a switch from 12 weeks
- **THEN** the threshold charts' y axes, the sport split bar segments and the weekly table values also move to their new values over the animation instead of switching at once

#### Scenario: Reduced motion on Stats
- **WHEN** the user prefers reduced motion and picks another range
- **THEN** the sections show the new range without animation
