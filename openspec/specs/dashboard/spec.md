# dashboard Specification

## Purpose

The Dashboard is the app's start screen: it shows the athlete's current fitness, fatigue and form, how they developed, how recovery markers move, and how much was trained per sport in recent weeks.

## Requirements

### Requirement: Current form
The Dashboard SHALL show today's fitness (CTL), fatigue (ATL) and form (TSB), where today is the browser's local date, as whole numbers.

#### Scenario: Today's values
- **WHEN** the user opens the Dashboard and today's series entry has CTL 48.6, ATL 61.2 and TSB -12.6
- **THEN** the Dashboard shows Fitness 49, Fatigue 61 and Form -13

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

### Requirement: Weekly totals by sport
The Dashboard SHALL list the last 8 Monday-to-Sunday weeks, newest first and including the current week, each with its start date, total time and load, and the time and load of each sport trained that week.

#### Scenario: Recent weeks listed
- **WHEN** the user opens the Dashboard
- **THEN** 8 weeks are listed, the first being the current week, each starting on a Monday

#### Scenario: Week without training
- **WHEN** one of the 8 weeks has no activities
- **THEN** it is listed with zero time and load

### Requirement: Dashboard empty state
When no activities are stored, the Dashboard SHALL replace the charts and weekly list with a short message linking to Settings.

#### Scenario: No activities
- **WHEN** the user opens the Dashboard before any activity was imported
- **THEN** it shows a message with a link to Settings and no charts

### Requirement: Dashboard on a phone
The Dashboard SHALL be usable from 360 px width: charts fit the screen width and nothing requires horizontal scrolling.

#### Scenario: Phone viewport
- **WHEN** the Dashboard is opened on a 390 px wide viewport
- **THEN** current values, charts and weekly totals are readable without horizontal scrolling
