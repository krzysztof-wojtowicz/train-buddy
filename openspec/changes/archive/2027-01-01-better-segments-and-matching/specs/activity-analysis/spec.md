# Spec Delta

## MODIFIED Requirements

### Requirement: Plan comparison API
The detail API SHALL return a plan comparison when the activity has a plan match score: the workout name, planned duration and load, the planned steps with repeats expanded (type, duration, distance of a distance step, intensity and target text, or none), and when paired the source, one score per step and the recorded part of each step with its joined laps as one. An approximate match SHALL have no paired source and no step scores.

#### Scenario: Paired comparison
- **WHEN** a ride with 8 device segments fulfils a workout of warm-up, 3x (interval at 250-265 W, rest) and cool-down
- **THEN** the comparison holds 8 planned steps in order, the third with target "250-265w", paired source device and 8 step scores

#### Scenario: Approximate comparison
- **WHEN** a run with 3 laps and 5 detected segments fulfils a workout of 8 steps
- **THEN** the comparison holds the 8 planned steps and the planned totals, no paired source and no step scores

#### Scenario: No comparison without a match
- **WHEN** an activity fulfils no workout, or one without steps
- **THEN** the detail holds no plan comparison

### Requirement: Plan step table
With a paired source, the Plan view SHALL list each planned step with its type chip, length (the distance of a distance step) and target (a dash without one) next to the paired segment's duration and its average heart rate, power (when the activity has power) and pace (run family) or speed, and the step score in the success color at 90 or more, warning at 70-89 and danger below 70.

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

#### Scenario: Distance step
- **WHEN** a planned interval of 300 m was run in 57 s
- **THEN** its row shows the length "300 m" and the time "0:57"

#### Scenario: Step done in several laps
- **WHEN** a planned warm-up was recorded as two laps of 300 s and 100 s
- **THEN** its row shows "6:40", and hovering it shades both laps
