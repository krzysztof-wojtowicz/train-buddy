# Spec Delta

## MODIFIED Requirements

### Requirement: Week list on a phone
Below 1100 px each week SHALL be its header above its days, with the days stacked in a column. In the active week each day SHALL show its header and full tiles. In a compact week each day SHALL take one line: its weekday and date, then its compact tiles side by side. The Planner SHALL be usable from 360 px without horizontal scrolling, every workout dated today or later movable through its dialog.

#### Scenario: Phone viewport
- **WHEN** the Planner is opened 390 px wide
- **THEN** each week shows its header above its seven stacked days, the active week with full tiles and the others one line per day, and nothing scrolls horizontally

#### Scenario: Desktop columns
- **WHEN** the Planner is opened at least 1100 px wide
- **THEN** each week's seven days are side by side right of its header

#### Scenario: Empty days take little room
- **WHEN** a compact week with one workout is shown on an 874 x 402 px viewport
- **THEN** each day without tiles is one text line high, and the day with the workout only as high as its tile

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
