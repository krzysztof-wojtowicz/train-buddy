## ADDED Requirements

### Requirement: Last activity card
The Dashboard SHALL show a card with the newest activity: its name, a marker in its sport family color, its local date, moving time, distance and load. A missing distance SHALL be omitted. The whole card SHALL link to that activity's page.

#### Scenario: Newest activity shown
- **WHEN** the newest activity is "Morning Run", a run on 20 December 2026 with 52 min moving time, 10.2 km and load 64
- **THEN** the card shows "Morning Run", a run-colored marker, the date, 52 min, 10.2 km and 64

#### Scenario: Card opens the activity
- **WHEN** the user clicks the Last activity card
- **THEN** the app opens that activity's page

#### Scenario: Activity without distance
- **WHEN** the newest activity has no distance
- **THEN** the card shows its moving time and load and no distance

### Requirement: Month calendar
The Dashboard SHALL show a calendar card of one month, by default the month of today (the browser's local date), as weeks from Monday to Sunday, with the month name and previous and next month arrows. Today SHALL be highlighted. Days outside the shown month SHALL be dimmed.

#### Scenario: Current month by default
- **WHEN** the user opens the Dashboard on 21 December 2026
- **THEN** the calendar shows December 2026 with Monday 30 November as its first cell and 21 December highlighted

#### Scenario: Next month
- **WHEN** the calendar shows December 2026 and the user presses the next arrow
- **THEN** it shows January 2027

### Requirement: Calendar day entries
Each calendar day SHALL show one dot per entry in its sport family color: a filled dot per activity done that day, an outlined dot per planned workout with status `planned`, and a muted outlined dot per workout with status `skipped`. A planned workout fulfilled by an activity SHALL show only the activity's dot. Each dot SHALL have an accessible name with the entry's name.

#### Scenario: Done and planned days
- **WHEN** 20 December has one run done and 23 December has one planned ride
- **THEN** 20 December shows a filled run-colored dot and 23 December an outlined ride-colored dot

#### Scenario: Fulfilled plan shows once
- **WHEN** a planned run on 18 December is fulfilled by a run activity
- **THEN** 18 December shows one filled run-colored dot

#### Scenario: Skipped workout
- **WHEN** a planned workout on 15 December has status `skipped`
- **THEN** 15 December shows a muted outlined dot

### Requirement: Calendar day links
A day with exactly one activity and no other entry SHALL link to that activity. Any other day with entries SHALL link to the planner on the week of that day. A day without entries SHALL not be a link.

#### Scenario: Single activity day
- **WHEN** the user clicks 20 December, which has one activity and no planned workout
- **THEN** the app opens that activity's page

#### Scenario: Day with plans
- **WHEN** the user clicks 23 December, which has a planned workout
- **THEN** the app opens the planner on the week of 21 December

#### Scenario: Empty day
- **WHEN** a day has no entries
- **THEN** it is not a link

### Requirement: Dashboard widget layout
On viewports at least 768 px wide, below the tiles and the fitness chart, the Dashboard SHALL show two equal columns: Last activity above the week card on the left and the calendar on the right. Below 768 px they SHALL stack in one column in the order Last activity, week card, calendar. The Dashboard SHALL be usable from 360 px width without horizontal scrolling.

#### Scenario: Desktop widget columns
- **WHEN** the Dashboard is opened on a viewport at least 768 px wide
- **THEN** Last activity and the week card share the left half below the fitness chart and the calendar fills the right half

#### Scenario: Phone viewport
- **WHEN** the Dashboard is opened on a 390 px wide viewport
- **THEN** the form tiles share one row above the fitness chart, the cards stack as Last activity, week card, calendar, and nothing needs horizontal scrolling

#### Scenario: Desktop tile column
- **WHEN** the Dashboard is opened on a viewport at least 768 px wide
- **THEN** the Fitness, Fatigue and Form tiles are stacked vertically to the left of the fitness chart

## MODIFIED Requirements

### Requirement: Fitness chart
The Dashboard SHALL chart daily CTL, ATL and TSB over a range the user picks from 6 weeks, 3 months and 1 year, ending today. The default range SHALL be 3 months. Hovering a day SHALL show its date, values and daily load. Dates on the axis and on hover SHALL show the day, month or year only, never a time of day.

#### Scenario: Default range
- **WHEN** the user opens the Dashboard
- **THEN** the chart covers the last 3 months up to today

#### Scenario: Change range
- **WHEN** the user picks 1 year
- **THEN** the chart is redrawn for the last year, without a page reload

#### Scenario: Dates without time
- **WHEN** the user hovers a day on the fitness chart, at any range
- **THEN** the shown date and the axis labels contain no time of day

### Requirement: Dashboard empty state
When no activities are stored, the Dashboard SHALL replace the chart and the cards with a short message linking to Settings.

#### Scenario: No activities
- **WHEN** the user opens the Dashboard before any activity was imported
- **THEN** it shows a message with a link to Settings and no charts

### Requirement: Page-wide range toggle
The chart range toggle SHALL sit in the Dashboard header next to the page title, apart from the cards, and SHALL apply to the fitness chart.

#### Scenario: Toggle in the header
- **WHEN** the user opens the Dashboard
- **THEN** the range toggle is shown in the header row with the "Dashboard" title and does not touch any card

### Requirement: Animated range change
When the chart range changes and the new data has loaded, the fitness chart SHALL animate its visible dates from the old range to the new one in under 400 ms: zooming out when the range grows and zooming in when it shrinks. When the user prefers reduced motion, the chart SHALL switch to the new range without animation.

#### Scenario: Range grows zooms out
- **WHEN** the user switches from 3 months to 1 year and the data has loaded
- **THEN** the fitness chart zooms out from the last 3 months to the last year, without a page reload

#### Scenario: Range shrinks zooms in
- **WHEN** the user switches from 1 year to 6 weeks
- **THEN** the fitness chart zooms in from the last year to the last 6 weeks

#### Scenario: Reduced motion
- **WHEN** the user prefers reduced motion and picks a different range
- **THEN** the chart shows the new range without animation

### Requirement: Week totals by sport
The Dashboard SHALL show one Monday-to-Sunday week in a card, by default the last complete week before the current one. The card SHALL name the week ("Last week", "This week" or its date range) and show its total time, distance and load, and the time, distance and load of each sport trained that week. A sport or week without distance SHALL show a dash for distance.

#### Scenario: Last week by default
- **WHEN** the user opens the Dashboard on Wednesday 23 December 2026
- **THEN** the week card shows "Last week" with the totals of Monday 14 to Sunday 20 December

#### Scenario: Week without training
- **WHEN** the shown week has no activities
- **THEN** it is shown with zero time and load and "No training"

#### Scenario: Distance by sport
- **WHEN** the shown week has runs of 10 km and 12 km and a ride of 45 km
- **THEN** the run row shows 22 km, the ride row 45 km and the total 67 km

#### Scenario: Sport without distance
- **WHEN** the shown week has a gym session without distance
- **THEN** the gym row shows a dash for distance

## REMOVED Requirements

### Requirement: Wellness trends
**Reason**: The Dashboard focuses on form, the last session, the week and the calendar; sparse wellness charts move to a later Health page.
**Migration**: None for the user yet. `WellnessChart`, `MetricCard`, `metrics.ts` and the wellness fields of the daily series API are kept for the Health page.

### Requirement: Latest wellness value
**Reason**: Removed with the wellness cards; it returns with the Health page.
**Migration**: `MetricCard` keeps the latest-value logic.

### Requirement: Dashboard on a phone
**Reason**: Replaced by Dashboard widget layout, which covers the new cards and drops the wellness row.
**Migration**: None.
