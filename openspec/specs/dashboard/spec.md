# dashboard Specification

## Purpose

The Dashboard is the app's start screen: it shows the athlete's current fitness, fatigue and form, how they developed, how recovery markers move, and how much was trained per sport in recent weeks.

## Requirements

### Requirement: Current form
The Dashboard SHALL show today's fitness (CTL), fatigue (ATL) and form (TSB), where today is the browser's local date, as whole numbers. Each value SHALL be shown in its own tile together with its change against the value 7 days earlier, as a signed whole number; without a series entry 7 days earlier no change SHALL be shown. The Form tile SHALL also show the form zone of today's form value.

#### Scenario: Today's values
- **WHEN** the user opens the Dashboard and today's series entry has CTL 48.6, ATL 61.2 and TSB -12.6
- **THEN** the Dashboard shows Fitness 49, Fatigue 61 and Form -13

#### Scenario: Change against last week
- **WHEN** today's CTL is 48.6 and the CTL 7 days earlier was 45.2
- **THEN** the Fitness tile shows a change of +3

#### Scenario: No change
- **WHEN** today's ATL differs from the ATL 7 days earlier by less than 0.5
- **THEN** the Fatigue tile shows a change of 0

#### Scenario: No entry a week ago
- **WHEN** the daily series has no entry for the day 7 days before today
- **THEN** the tiles show today's values without a change

#### Scenario: Form zone
- **WHEN** today's TSB is -12.6
- **THEN** the Form tile shows the zone "Optimal"

### Requirement: Form zones
The form zone SHALL be derived from the TSB value: above 20 "Transition", above 5 up to 20 "Fresh", from -10 up to 5 "Grey zone", from -30 up to below -10 "Optimal", below -30 "High risk".

#### Scenario: Zone boundaries
- **WHEN** TSB is 25, 20, 5, -10, -10.5, -30 or -31
- **THEN** the zone is respectively "Transition", "Fresh", "Grey zone", "Grey zone", "Optimal", "Optimal" and "High risk"

### Requirement: Fitness chart
The Dashboard SHALL chart daily CTL, ATL and TSB over a range the user picks from 6 weeks, 3 months and 1 year, ending today. The default range SHALL be 3 months. Hovering a day SHALL show its date, values and daily load.

#### Scenario: Default range
- **WHEN** the user opens the Dashboard
- **THEN** the chart covers the last 3 months up to today

#### Scenario: Change range
- **WHEN** the user picks 1 year
- **THEN** the chart and the wellness charts are redrawn for the last year, without a page reload

### Requirement: Wellness trends
Over the same range the Dashboard SHALL chart HRV, resting heart rate and sleep duration. Days without a value SHALL appear as gaps. A measure with no value in the whole range SHALL show "No data" instead of an empty chart.

#### Scenario: Gaps in wellness
- **WHEN** HRV is missing on some days of the range
- **THEN** the HRV line has gaps on those days and is drawn on the others

#### Scenario: Measure never recorded
- **WHEN** no day in the range has a sleep value
- **THEN** the sleep chart is replaced by "No data"

### Requirement: Latest wellness value
Each wellness card SHALL show the latest recorded value of its measure in the chart range, with its unit, above the chart. A measure with no value in the range SHALL show no latest value.

#### Scenario: Latest value shown
- **WHEN** the last HRV values in the range are 62 ms two days ago and missing yesterday and today
- **THEN** the HRV card shows 62 ms as its latest value

#### Scenario: Latest value follows the range
- **WHEN** the user picks a different chart range
- **THEN** each wellness card shows the latest value of the new range

### Requirement: Weekly totals by sport
The Dashboard SHALL list the last 8 Monday-to-Sunday weeks, newest first and including the current week, each with its start date, total time and load, and the time and load of each sport trained that week.

#### Scenario: Recent weeks listed
- **WHEN** the user opens the Dashboard
- **THEN** 8 weeks are listed, the first being the current week, each starting on a Monday

#### Scenario: Week without training
- **WHEN** one of the 8 weeks has no activities
- **THEN** it is listed with zero time and load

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

### Requirement: Dashboard empty state
When no activities are stored, the Dashboard SHALL replace the charts and weekly list with a short message linking to Settings.

#### Scenario: No activities
- **WHEN** the user opens the Dashboard before any activity was imported
- **THEN** it shows a message with a link to Settings and no charts

### Requirement: Dashboard on a phone
The Dashboard SHALL be usable from 360 px width: charts fit the screen width and nothing requires horizontal scrolling. On viewports at least 768 px wide the wellness cards SHALL sit side by side in one row; below that they SHALL stack in one column. The Fitness, Fatigue and Form tiles SHALL sit side by side at every supported width.

#### Scenario: Phone viewport
- **WHEN** the Dashboard is opened on a 390 px wide viewport
- **THEN** current values, charts and weekly totals are readable without horizontal scrolling, the three form tiles share one row and the wellness cards are stacked

#### Scenario: Desktop wellness row
- **WHEN** the Dashboard is opened on a viewport at least 768 px wide
- **THEN** the HRV, resting heart rate and sleep cards sit side by side in one row
