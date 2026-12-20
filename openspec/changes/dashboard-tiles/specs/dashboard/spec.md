# Spec Delta

## MODIFIED Requirements

### Requirement: Current form
The Dashboard SHALL show today's fitness (CTL), fatigue (ATL) and form (TSB), where today is the browser's local date, as whole numbers. Each value SHALL be shown in its own tile together with its change against the value 7 days earlier, as a signed whole number; without a series entry 7 days earlier no change SHALL be shown. The Form tile SHALL also show the form zone of today's form value.

#### Scenario: Today's values
- **WHEN** the user opens the Dashboard and today's series entry has CTL 48.6, ATL 61.2 and TSB -12.6
- **THEN** the Dashboard shows Fitness 49, Fatigue 61 and Form -13

#### Scenario: Change against last week
- **WHEN** today's CTL is 48.6 and the CTL 7 days earlier was 45.2
- **THEN** the Fitness tile shows a change of +3

#### Scenario: No change
- **WHEN** today's ATL rounds to the same whole number as the ATL 7 days earlier
- **THEN** the Fatigue tile shows a change of 0

#### Scenario: No entry a week ago
- **WHEN** the daily series has no entry for the day 7 days before today
- **THEN** the tiles show today's values without a change

#### Scenario: Form zone
- **WHEN** today's TSB is -12.6
- **THEN** the Form tile shows the zone "Optimal"

### Requirement: Dashboard on a phone
The Dashboard SHALL be usable from 360 px width: charts fit the screen width and nothing requires horizontal scrolling. On viewports at least 768 px wide the wellness cards SHALL sit side by side in one row; below that they SHALL stack in one column. The Fitness, Fatigue and Form tiles SHALL sit side by side at every supported width.

#### Scenario: Phone viewport
- **WHEN** the Dashboard is opened on a 390 px wide viewport
- **THEN** current values, charts and weekly totals are readable without horizontal scrolling, the three form tiles share one row and the wellness cards are stacked

#### Scenario: Desktop wellness row
- **WHEN** the Dashboard is opened on a viewport at least 768 px wide
- **THEN** the HRV, resting heart rate and sleep cards sit side by side in one row

## ADDED Requirements

### Requirement: Form zones
The form zone SHALL be derived from the TSB value: above 20 "Transition", above 5 up to 20 "Fresh", from -10 up to 5 "Grey zone", from -30 up to below -10 "Optimal", below -30 "High risk".

#### Scenario: Zone boundaries
- **WHEN** TSB is 25, 20, 5, -10, -10.5, -30 or -31
- **THEN** the zone is respectively "Transition", "Fresh", "Grey zone", "Grey zone", "Optimal", "Optimal" and "High risk"

### Requirement: Latest wellness value
Each wellness card SHALL show the latest recorded value of its measure in the chart range, with its unit, above the chart. A measure with no value in the range SHALL show no latest value.

#### Scenario: Latest value shown
- **WHEN** the last HRV values in the range are 62 ms two days ago and missing yesterday and today
- **THEN** the HRV card shows 62 ms as its latest value

#### Scenario: Latest value follows the range
- **WHEN** the user picks a different chart range
- **THEN** each wellness card shows the latest value of the new range

### Requirement: Sport-colored weekly load
Each listed week SHALL show a horizontal bar of its load split into one segment per sport family trained that week, each segment as wide as that family's share of the week's load and drawn in that family's color. Each sport row SHALL carry a marker in its family's color. A legend SHALL name every family present in the listed weeks with its color.

#### Scenario: Segments by family
- **WHEN** a week has load 300, of which Run 150, Trail run 30 and Ride 120
- **THEN** its bar has a run-colored segment of 60% and a ride-colored segment of 40%

#### Scenario: Week without load
- **WHEN** a week has zero load
- **THEN** its bar has no segments

#### Scenario: Legend lists present families
- **WHEN** the listed weeks contain only run and gym sports
- **THEN** the legend shows exactly the Run and Gym families with their colors
