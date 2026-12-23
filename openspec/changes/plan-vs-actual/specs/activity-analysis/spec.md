# Spec Delta

## MODIFIED Requirements

### Requirement: Laps card on the detail screen
Every activity SHALL show a laps card under a "Laps" heading, set apart from the zones: the activity profile of the shown source, then a table of its segments with number, type chip, duration, distance, pace (run family) or speed, average heart rate, and average power when any segment has power. A toggle right of the heading SHALL offer Plan (with a plan comparison), Device and Detected where present, the first chosen on opening; with one option none is shown.

#### Scenario: Laps shown
- **WHEN** a run with five laps is shown
- **THEN** a table lists five laps with type, duration, distance, pace and average heart rate, and Device is chosen

#### Scenario: Single lap still shown
- **WHEN** an activity has one lap
- **THEN** the laps card shows that lap, and the toggle when detected segments exist

#### Scenario: No laps shows detected
- **WHEN** an activity without laps has 3 detected segments
- **THEN** the laps card shows those 3 segments and no toggle

#### Scenario: Switch to detected
- **WHEN** the user picks Detected on a run with five laps and 7 detected segments
- **THEN** the table and the profile show the 7 detected segments

#### Scenario: Lap row highlight
- **WHEN** the user hovers a lap
- **THEN** its whole row is highlighted

#### Scenario: Zones and laps apart
- **WHEN** a run with heart-rate zones and five laps is shown
- **THEN** the zone bars (each percentage right after its bar) are under "Heart rate zones" and the laps table, in its own bordered card, under a separate "Laps" heading

#### Scenario: Plan chosen on opening
- **WHEN** a run that fulfils a workout with steps and has five laps is opened
- **THEN** the toggle offers Plan, Device and Detected, and Plan is chosen

#### Scenario: No plan option without a comparison
- **WHEN** an activity fulfils no workout
- **THEN** the toggle offers only Device and Detected

## ADDED Requirements

### Requirement: Plan comparison API
The detail API SHALL return a plan comparison when the activity has a plan match score: the workout name, planned duration and load, the planned steps with repeats expanded (type, duration, intensity and target text, or none), and the paired source with one score per step when paired one to one. An approximate match SHALL have no paired source and no step scores.

#### Scenario: Paired comparison
- **WHEN** a ride with 8 device segments fulfils a workout of warm-up, 3x (interval at 250-265 W, rest) and cool-down
- **THEN** the comparison holds 8 planned steps in order, the third with target "250-265w", paired source device and 8 step scores

#### Scenario: Approximate comparison
- **WHEN** a run with 3 laps and 5 detected segments fulfils a workout of 8 steps
- **THEN** the comparison holds the 8 planned steps and the planned totals, no paired source and no step scores

#### Scenario: No comparison without a match
- **WHEN** an activity fulfils no workout, or one without steps
- **THEN** the detail holds no plan comparison

### Requirement: Plan view in the laps card
The Plan view SHALL show the planned workout profile above the done profile of the paired source (when approximate: device, else detected), both scaled to one time axis, then a totals line comparing planned duration and load with done moving time and load.

#### Scenario: Two profiles on one axis
- **WHEN** a 60 min workout is done in 66 min
- **THEN** the planned profile spans 60/66 of the width of the done profile

#### Scenario: Totals line
- **WHEN** the plan is 1:05 and load 62 and the activity has 1:03 moving and load 60
- **THEN** the totals line shows "Planned 1:05 · 62" and "Done 1:03 · 60"

### Requirement: Plan step table
With a paired source, the Plan view SHALL list each planned step with its type chip, length and target (a dash without one) next to the paired segment's duration and its average heart rate, power (when the activity has power) and pace (run family) or speed, and the step score in the success color at 90 or more, warning at 70-89 and danger below 70.

#### Scenario: Step rows
- **WHEN** the paired ride's third step is a 5 min interval at 250-265 W done in 5:00 at 261 W with score 98
- **THEN** its row shows the interval chip, "5:00", "250-265w", "5:00", "261 W" and "98" in the success color

#### Scenario: Step without target
- **WHEN** a planned cool-down has no target
- **THEN** its target cell shows a dash

#### Scenario: Weak step
- **WHEN** a step scores 64
- **THEN** its score is in the danger color

#### Scenario: Row highlight with the chart
- **WHEN** the user hovers a step row
- **THEN** the row is highlighted and its segment is shaded on the combined chart, as for a lap row

### Requirement: Approximate plan view
Without a paired source, the Plan view SHALL show the profiles and the totals line with the note "Laps do not follow the plan steps", and no step table.

#### Scenario: Laps differ from steps
- **WHEN** the comparison has no paired source
- **THEN** the Plan view shows both profiles, the totals line and the note, and no table
