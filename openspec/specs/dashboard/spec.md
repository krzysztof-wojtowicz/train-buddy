# dashboard Specification

## Purpose

The Dashboard is the app's start screen: it shows the athlete's current fitness, fatigue and form, how they developed, how recovery markers move, and how much was trained per sport in recent weeks.

## Requirements

### Requirement: Current form
The Dashboard SHALL show today's fitness (CTL), fatigue (ATL) and form (TSB), where today is the browser's local date, as whole numbers. Each value SHALL be shown in its own tile with its change against the value 7 days earlier to the right of the value (below it under 768 px when it does not fit), as a signed whole number labelled "vs 7d"; without a series entry 7 days earlier no change SHALL be shown. The Form tile SHALL also show the form zone of today's form value.

#### Scenario: Today's values
- **WHEN** the user opens the Dashboard and today's series entry has CTL 48.6, ATL 61.2 and TSB -12.6
- **THEN** the Dashboard shows Fitness 49, Fatigue 61 and Form -13

#### Scenario: Change against last week
- **WHEN** today's CTL is 48.6 and the CTL 7 days earlier was 45.2
- **THEN** the Fitness tile shows a change of +3

#### Scenario: Change reference shown
- **WHEN** a tile shows a change on a viewport at least 768 px wide
- **THEN** the change sits to the right of the value and is labelled "vs 7d"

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
The Dashboard SHALL chart daily CTL, ATL and TSB over a range the user picks from 6 weeks, 3 months and 1 year, ending today. The default range SHALL be 3 months. Hovering a day SHALL show its date, values and daily load. Dates on the axis and on hover SHALL show the day, month or year only, never a time of day.

#### Scenario: Default range
- **WHEN** the user opens the Dashboard
- **THEN** the chart covers the last 3 months up to today

#### Scenario: Change range
- **WHEN** the user picks 1 year
- **THEN** the chart and the wellness charts are redrawn for the last year, without a page reload

#### Scenario: Dates without time
- **WHEN** the user hovers a day on the fitness chart or any wellness chart, at any range
- **THEN** the shown date and the axis labels contain no time of day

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

### Requirement: Dashboard empty state
When no activities are stored, the Dashboard SHALL replace the charts and weekly list with a short message linking to Settings.

#### Scenario: No activities
- **WHEN** the user opens the Dashboard before any activity was imported
- **THEN** it shows a message with a link to Settings and no charts

### Requirement: Dashboard on a phone
The Dashboard SHALL be usable from 360 px width: charts fit the screen width and nothing requires horizontal scrolling. On viewports at least 768 px wide the wellness cards SHALL sit side by side in one row and the Fitness, Fatigue and Form tiles SHALL be stacked in a column beside the fitness chart. Below 768 px the wellness cards SHALL stack in one column and the three tiles SHALL share one row above the fitness chart.

#### Scenario: Phone viewport
- **WHEN** the Dashboard is opened on a 390 px wide viewport
- **THEN** current values, charts and the week card are readable without horizontal scrolling, the three form tiles share one row above the fitness chart and the wellness cards are stacked

#### Scenario: Desktop wellness row
- **WHEN** the Dashboard is opened on a viewport at least 768 px wide
- **THEN** the HRV, resting heart rate and sleep cards sit side by side in one row

#### Scenario: Desktop tile column
- **WHEN** the Dashboard is opened on a viewport at least 768 px wide
- **THEN** the Fitness, Fatigue and Form tiles are stacked vertically to the left of the fitness chart

### Requirement: Colored form changes
Each tile's change SHALL be colored by what it means for its metric. Fitness: a rise in the success color, a fall in the danger color. Fatigue: a rise of 10 or more in the warning color, a fall in the success color. Form: a move toward the band from -30 to 20 in the success color, a move further below -30 in the danger color, a move further above 20 in the warning color. Every other change, including 0, SHALL use the muted color.

#### Scenario: Fitness rises
- **WHEN** the Fitness change is +3
- **THEN** it is shown in the success color

#### Scenario: Fitness falls
- **WHEN** the Fitness change is -2
- **THEN** it is shown in the danger color

#### Scenario: Fatigue ramps sharply
- **WHEN** the Fatigue change is +12
- **THEN** it is shown in the warning color

#### Scenario: Fatigue rises moderately
- **WHEN** the Fatigue change is +6
- **THEN** it is shown in the muted color

#### Scenario: Fatigue falls
- **WHEN** the Fatigue change is -5
- **THEN** it is shown in the success color

#### Scenario: Form moves deeper into high risk
- **WHEN** TSB was -32 a week ago and is -38 today
- **THEN** the Form change -6 is shown in the danger color

#### Scenario: Form recovers toward the band
- **WHEN** TSB was -36 a week ago and is -28 today
- **THEN** the Form change +8 is shown in the success color

#### Scenario: Form moves further into transition
- **WHEN** TSB was 22 a week ago and is 26 today
- **THEN** the Form change +4 is shown in the warning color

#### Scenario: Form moves inside the band
- **WHEN** TSB was -15 a week ago and is -5 today
- **THEN** the Form change +10 is shown in the muted color

#### Scenario: Zero change
- **WHEN** any tile's change is 0
- **THEN** it is shown in the muted color

### Requirement: Page-wide range toggle
The chart range toggle SHALL sit in the Dashboard header next to the page title, apart from the cards, and SHALL apply to the fitness chart and every wellness chart.

#### Scenario: Toggle in the header
- **WHEN** the user opens the Dashboard
- **THEN** the range toggle is shown in the header row with the "Dashboard" title and does not touch any card

### Requirement: Animated range change
When the chart range changes and the new data has loaded, each chart SHALL animate its visible dates from the old range to the new one in under 400 ms: zooming out when the range grows and zooming in when it shrinks. When the user prefers reduced motion, the charts SHALL switch to the new range without animation.

#### Scenario: Range grows zooms out
- **WHEN** the user switches from 3 months to 1 year and the data has loaded
- **THEN** the fitness and wellness charts zoom out from the last 3 months to the last year, without a page reload

#### Scenario: Range shrinks zooms in
- **WHEN** the user switches from 1 year to 6 weeks
- **THEN** the charts zoom in from the last year to the last 6 weeks

#### Scenario: Reduced motion
- **WHEN** the user prefers reduced motion and picks a different range
- **THEN** the charts show the new range without animation

### Requirement: Week picker
The week card SHALL offer previous and next arrows and a button showing the selected week that opens a list of the 12 most recent weeks, newest first, labelled "This week", "Last week" or the week's date range. Picking an entry or an arrow SHALL load that week. The next arrow SHALL be disabled on the current week. The list SHALL be operable by keyboard and close on Escape or on a click outside it.

#### Scenario: Previous week by arrow
- **WHEN** the card shows last week and the user presses the previous arrow
- **THEN** the card shows the week before last week

#### Scenario: No week after the current one
- **WHEN** the card shows the current week
- **THEN** the next arrow is disabled

#### Scenario: Pick from the list
- **WHEN** the user opens the week list and picks the fourth entry
- **THEN** the list closes and the card shows the week three weeks before the current week

#### Scenario: Close by keyboard
- **WHEN** the week list is open and the user presses Escape
- **THEN** the list closes, focus returns to the week button and the shown week does not change

### Requirement: Week totals by sport
The Dashboard SHALL show one Monday-to-Sunday week in a card, by default the last complete week before the current one. The card SHALL name the week ("Last week", "This week" or its date range) and show its total time and load, and the time and load of each sport trained that week.

#### Scenario: Last week by default
- **WHEN** the user opens the Dashboard on Wednesday 23 December 2026
- **THEN** the week card shows "Last week" with the totals of Monday 14 to Sunday 20 December

#### Scenario: Week without training
- **WHEN** the shown week has no activities
- **THEN** it is shown with zero time and load and "No training"

### Requirement: Sport-colored week load
The shown week SHALL have a horizontal bar of its load split into one segment per sport family trained that week. Each segment SHALL be as wide as that family's share of the week's load and drawn in that family's color. Each sport row SHALL carry a marker in its family's color.

#### Scenario: Segments by family
- **WHEN** a week has load 300, of which Run 150, Trail run 30 and Ride 120
- **THEN** its bar has a run-colored segment of 60% and a ride-colored segment of 40%

#### Scenario: Week without load
- **WHEN** a week has zero load
- **THEN** its bar has no segments

#### Scenario: Sport rows carry family color
- **WHEN** the shown week has a Trail run
- **THEN** the Trail run row has a marker in the run family color

### Requirement: Stable week picker
The week button SHALL keep one width for every label, so the arrows never move. The week list SHALL open fully inside the viewport, above the button when there is no room below it.

#### Scenario: Arrows stay in place
- **WHEN** the user moves from "Last week" to "30 Nov – 6 Dec" with the previous arrow
- **THEN** both arrows stay at the same position on screen

#### Scenario: List stays on screen
- **WHEN** the week card is near the bottom of the viewport and the user opens the week list
- **THEN** the whole list is visible inside the viewport

### Requirement: Dashboard refits on resize
When the browser window is resized, wider or narrower, the tiles, cards and charts SHALL refit to the new width.

#### Scenario: Window gets narrower
- **WHEN** the user narrows the browser window from 1280 px to 800 px
- **THEN** the tiles, cards and charts shrink to the new width and nothing extends past the screen
