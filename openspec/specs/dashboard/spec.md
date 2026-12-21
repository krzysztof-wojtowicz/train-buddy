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
- **THEN** the chart is redrawn for the last year, without a page reload

#### Scenario: Dates without time
- **WHEN** the user hovers a day on the fitness chart, at any range
- **THEN** the shown date and the axis labels contain no time of day

### Requirement: Dashboard empty state
When no activities are stored, the Dashboard SHALL replace the chart and the cards with a short message linking to Settings.

#### Scenario: No activities
- **WHEN** the user opens the Dashboard before any activity was imported
- **THEN** it shows a message with a link to Settings and no charts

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
The Dashboard SHALL show one Monday-to-Sunday week in a card, by default the last complete week before the current one. The card SHALL name the week ("Last week", "This week" or its date range) and show its total time, distance and load, and the time, distance and load of each sport group trained that week. A group or week without distance SHALL show a dash for distance.

#### Scenario: Last week by default
- **WHEN** the user opens the Dashboard on Wednesday 23 December 2026
- **THEN** the week card shows "Last week" with the totals of Monday 14 to Sunday 20 December

#### Scenario: Week without training
- **WHEN** the shown week has no activities
- **THEN** it is shown with zero time and load and "No training"

#### Scenario: Distance by sport
- **WHEN** the shown week has runs of 10 km and 12 km, a trail run of 5 km and a ride of 45 km
- **THEN** the All run row shows 27 km, the All ride row 45 km and the total 72 km

#### Scenario: Sport without distance
- **WHEN** the shown week has a strength session without distance
- **THEN** the Other row shows a dash for distance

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

### Requirement: Last activity card
The Dashboard SHALL show a card with the newest activity: its name, a marker in its sport family color, its local date, moving time, distance and load. A missing distance SHALL be omitted. The whole card SHALL link to that activity's page. When the activity has a GPS track, the card SHALL show a thumbnail of the track on its right side: the line only, in the sport family color, without a map.

#### Scenario: Newest activity shown
- **WHEN** the newest activity is "Morning Run", a run on 20 December 2026 with 52 min moving time, 10.2 km and load 64
- **THEN** the card shows "Morning Run", a run-colored marker, the date, 52 min, 10.2 km and 64

#### Scenario: Card opens the activity
- **WHEN** the user clicks the Last activity card
- **THEN** the app opens that activity's page

#### Scenario: Activity without distance
- **WHEN** the newest activity has no distance
- **THEN** the card shows its moving time and load and no distance

#### Scenario: Track thumbnail
- **WHEN** the newest activity has a GPS track
- **THEN** the card shows the track's line on its right side, without a map background

#### Scenario: No track
- **WHEN** the newest activity has no GPS track, such as an indoor ride
- **THEN** the card shows no thumbnail

### Requirement: Month calendar
The Dashboard SHALL show a calendar card of one month, by default the month of today (the browser's local date), as 6 weeks from Monday to Sunday starting with the week of the month's first day. The header SHALL show the month name with previous and next month arrows beside it on the left and a Today button on the right that shows today's month. Today SHALL be outlined in the primary color. Days outside the shown month SHALL be dimmed.

#### Scenario: Current month by default
- **WHEN** the user opens the Dashboard on 21 December 2026
- **THEN** the calendar shows December 2026 with Monday 30 November as its first cell and 21 December outlined in the primary color

#### Scenario: Next month
- **WHEN** the calendar shows December 2026 and the user presses the next arrow
- **THEN** it shows January 2027

#### Scenario: Back to today
- **WHEN** the calendar shows March 2027 and the user presses Today
- **THEN** it shows the month of today

#### Scenario: Fixed number of weeks
- **WHEN** the calendar shows February 2027, which spans 4 weeks, or May 2027, which spans 6
- **THEN** both show 6 rows of weeks

### Requirement: Stable month header
The calendar's month name SHALL keep one width for every month, so the month arrows never move.

#### Scenario: Arrows stay in place
- **WHEN** the user moves from May 2027 to September 2027 with the next arrow
- **THEN** both arrows stay at the same position on screen

### Requirement: Calendar day entries
Each calendar day SHALL show one dot per entry in its sport family color: a filled dot per activity done that day, an outlined dot per planned workout with status `planned`, and a muted outlined dot per workout with status `skipped`. A planned workout fulfilled by an activity SHALL show only the activity's dot. A day with exactly one dot SHALL also show that entry's sport icon next to it. Each dot SHALL have an accessible name with the entry's name.

#### Scenario: Done and planned days
- **WHEN** 20 December has one run done and 23 December has one planned ride
- **THEN** 20 December shows a filled run-colored dot and 23 December an outlined ride-colored dot

#### Scenario: Fulfilled plan shows once
- **WHEN** a planned run on 18 December is fulfilled by a run activity
- **THEN** 18 December shows one filled run-colored dot

#### Scenario: Single entry shows its icon
- **WHEN** 20 December has one gravel ride and 16 December has a run and a ride
- **THEN** 20 December shows the ride-colored dot with the gravel ride icon and 16 December shows two dots without icons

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
On viewports at least 768 px wide, below the tiles and the fitness chart, the Dashboard SHALL show two equal columns: Recovery, then Last activity, then the week card on the left, and the calendar on the right. Below 768 px they SHALL stack in one column in the order Recovery, Last activity, week card, calendar. The Dashboard SHALL be usable from 360 px width without horizontal scrolling.

#### Scenario: Desktop widget columns
- **WHEN** the Dashboard is opened on a viewport at least 768 px wide
- **THEN** Recovery, Last activity and the week card share the left half below the fitness chart and the calendar fills the right half

#### Scenario: Phone viewport
- **WHEN** the Dashboard is opened on a 390 px wide viewport
- **THEN** the form tiles share one row above the fitness chart, the cards stack as Recovery, Last activity, week card, calendar, and nothing needs horizontal scrolling

#### Scenario: Desktop tile column
- **WHEN** the Dashboard is opened on a viewport at least 768 px wide
- **THEN** the Fitness, Fatigue and Form tiles are stacked vertically to the left of the fitness chart

### Requirement: Week picker controls
The week card SHALL offer previous and next arrows and a button showing the selected week that opens a list of recent weeks, newest first, labelled "This week", "Last week" or the week's date range. Picking an entry or an arrow SHALL load that week. The next arrow SHALL be disabled on the current week. The list SHALL be operable by keyboard and close on Escape or on a click outside it.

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

### Requirement: Level widget columns
On viewports at least 768 px wide the left widget column SHALL be as tall as the calendar, with the week card filling the space below Last activity, so the week card's height does not depend on the shown week.

#### Scenario: Week change keeps height
- **WHEN** the user picks a week with one sport after a week with four sports, on a viewport at least 768 px wide
- **THEN** the week card keeps its height and its bottom stays level with the calendar's

### Requirement: Week sport groups
The week card SHALL group sports as: "All run" (run, trail run), "All ride" (every ride sport, indoor included), "Orienteering", "Padel", "Disc golf", and "Other" for every other sport. Groups SHALL be listed by load, highest first. Each group SHALL have its own color, used for its row marker and its segment of a horizontal load bar, where each segment is as wide as the group's share of the week's load.

#### Scenario: Run and trail run together
- **WHEN** a week has a run with load 50 and a trail run with load 30
- **THEN** the card shows one "All run" row with load 80

#### Scenario: Orienteering on its own
- **WHEN** a week has a run and an orienteering session
- **THEN** the card shows an "All run" row and a separate "Orienteering" row in different colors

#### Scenario: Other sports
- **WHEN** a week has a strength session and a swim
- **THEN** both count in one "Other" row

#### Scenario: Segments by group
- **WHEN** a week has load 300, of which Run 150, Trail run 30 and Ride 120
- **THEN** its bar has an All run segment of 60% and an All ride segment of 40%

### Requirement: Recent weeks only
The week picker SHALL offer the current week and the 4 weeks before it, about one month, newest first. The previous arrow SHALL be disabled on the oldest of them.

#### Scenario: Oldest week reached
- **WHEN** the card shows the week 4 weeks before the current one
- **THEN** the previous arrow is disabled

#### Scenario: Week list length
- **WHEN** the user opens the week list
- **THEN** it holds 5 entries, from "This week" to the week 4 weeks before it

### Requirement: Sport icons
Every catalog sport SHALL have an icon in one shared line style. A sport without its own icon SHALL use the icon of `other`. The Last activity card SHALL show the activity's sport icon in its family color next to its color marker.

#### Scenario: Gravel icon on Last activity
- **WHEN** the newest activity is a `gravel_ride`
- **THEN** the Last activity card shows the gravel ride icon in the ride color next to the ride-colored marker

#### Scenario: Sport without icon
- **WHEN** a sport key has no icon of its own
- **THEN** the `other` icon is shown

### Requirement: Recovery card
The Dashboard SHALL show a Recovery card with three lines from the recovery summary: HRV status with the 7-day HRV average in ms, resting heart rate as the 7-day average in bpm with its whole-number difference to the 60-day mean labelled "vs normal", and last night's sleep as duration and score. A value without data SHALL show a dash.

#### Scenario: Recovery shown
- **WHEN** the HRV 7-day average is 52 ms within its normal range, the resting heart rate 7-day average is 51.6 with a 60-day mean of 49.4, and last night's sleep is 6 h 35 min with score 77
- **THEN** the card shows HRV "52 ms" with "Balanced", Resting HR "52 bpm" with "+2 vs normal", and Sleep "6 h 35 min" with score 77

#### Scenario: Recovery without data
- **WHEN** the recovery summary has no HRV average and no sleep
- **THEN** the HRV and sleep lines show a dash

### Requirement: HRV status
The HRV status SHALL compare the 7-day average with the normal range, the 60-day mean plus or minus one standard deviation: "Low" below it in the warning color, "High" above it in the warning color, "Balanced" inside it in the success color. Without a 7-day average or a baseline the status SHALL be "No baseline" in the muted color.

#### Scenario: Low HRV
- **WHEN** the HRV 7-day average is 41 and the baseline is 52 with a standard deviation of 6
- **THEN** the status is "Low" in the warning color

#### Scenario: No baseline yet
- **WHEN** the HRV baseline is null
- **THEN** the status is "No baseline" in the muted color

### Requirement: Sleep score color
The sleep score SHALL be colored by band: 80 or more in the success color, 60 to 79 in the warning color, below 60 in the danger color.

#### Scenario: Sleep score bands
- **WHEN** the sleep score is 85, 72 or 55
- **THEN** it is shown in the success, warning or danger color respectively

### Requirement: Resting heart rate change color
The resting heart rate difference SHALL be shown in the warning color when it is +3 or more, and in the muted color otherwise.

#### Scenario: Elevated resting heart rate
- **WHEN** the difference to the 60-day mean is +4
- **THEN** it is shown in the warning color
