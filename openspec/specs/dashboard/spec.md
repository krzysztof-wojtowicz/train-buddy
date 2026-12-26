# dashboard Specification

## Purpose

The start screen: current fitness, fatigue and form and their history, recovery markers, the last activity, recent weeks per sport and a month calendar.

## Requirements

### Requirement: Current form
The Dashboard SHALL show today's (browser local date) fitness (CTL), fatigue (ATL) and form (TSB) as whole numbers, each in its own tile with its signed whole-number change against 7 days earlier labelled "vs 7d", right of the value (below it under 768 px when it does not fit). Without a series entry 7 days earlier no change SHALL be shown. The Form tile SHALL also show today's form zone.

#### Scenario: Today's values
- **WHEN** today's entry has CTL 48.6, ATL 61.2 and TSB -12.6
- **THEN** the Dashboard shows Fitness 49, Fatigue 61 and Form -13

#### Scenario: Change against last week
- **WHEN** today's CTL is 48.6 and 7 days earlier it was 45.2
- **THEN** the Fitness tile shows +3

#### Scenario: Change reference shown
- **WHEN** a tile shows a change on a viewport at least 768 px wide
- **THEN** the change is right of the value and labelled "vs 7d"

#### Scenario: No change
- **WHEN** today's ATL differs from 7 days earlier by less than 0.5
- **THEN** the Fatigue tile shows 0

#### Scenario: No entry a week ago
- **WHEN** the series has no entry 7 days before today
- **THEN** the tiles show today's values without a change

#### Scenario: Form zone
- **WHEN** today's TSB is -12.6
- **THEN** the Form tile shows "Optimal"

### Requirement: Form zones
The form zone SHALL be derived from TSB: above 20 "Transition", above 5 up to 20 "Fresh", -10 up to 5 "Grey zone", -30 up to below -10 "Optimal", below -30 "High risk".

#### Scenario: Zone boundaries
- **WHEN** TSB is 25, 20, 5, -10, -10.5, -30 or -31
- **THEN** the zone is respectively "Transition", "Fresh", "Grey zone", "Grey zone", "Optimal", "Optimal" and "High risk"

### Requirement: Fitness chart
The Dashboard SHALL chart daily CTL, ATL and TSB over 6 weeks, 3 months (default) or 1 year ending today. Hovering a day SHALL show its date, values and daily load. Dates SHALL never show a time of day.

#### Scenario: Default range
- **WHEN** the user opens the Dashboard
- **THEN** the chart covers the last 3 months

#### Scenario: Change range
- **WHEN** the user picks 1 year
- **THEN** the chart shows the last year without a page reload

#### Scenario: Dates without time
- **WHEN** the user hovers a day at any range
- **THEN** the shown date and axis labels contain no time of day

### Requirement: Dashboard empty state
With no stored activities the Dashboard SHALL show a short message linking to Settings instead of charts and cards.

#### Scenario: No activities
- **WHEN** the user opens the Dashboard before any import
- **THEN** it shows a message linking to Settings and no charts

### Requirement: Colored form changes
Each tile's change SHALL be colored by meaning. Fitness: rise success, fall danger. Fatigue: rise of 10 or more warning, fall success. Form: a move toward the band -30 to 20 success, further below -30 danger, further above 20 warning. Every other change, including 0, SHALL be muted.

#### Scenario: Fitness rises
- **WHEN** the Fitness change is +3
- **THEN** it is in the success color

#### Scenario: Fitness falls
- **WHEN** the Fitness change is -2
- **THEN** it is in the danger color

#### Scenario: Fatigue ramps sharply
- **WHEN** the Fatigue change is +12
- **THEN** it is in the warning color

#### Scenario: Fatigue rises moderately
- **WHEN** the Fatigue change is +6
- **THEN** it is in the muted color

#### Scenario: Fatigue falls
- **WHEN** the Fatigue change is -5
- **THEN** it is in the success color

#### Scenario: Form moves deeper into high risk
- **WHEN** TSB went from -32 to -38
- **THEN** the change -6 is in the danger color

#### Scenario: Form recovers toward the band
- **WHEN** TSB went from -36 to -28
- **THEN** the change +8 is in the success color

#### Scenario: Form moves further into transition
- **WHEN** TSB went from 22 to 26
- **THEN** the change +4 is in the warning color

#### Scenario: Form moves inside the band
- **WHEN** TSB went from -15 to -5
- **THEN** the change +10 is in the muted color

#### Scenario: Zero change
- **WHEN** any tile's change is 0
- **THEN** it is in the muted color

### Requirement: Page-wide range toggle
The range toggle SHALL sit in the Dashboard header next to the title, apart from the cards, and apply to the fitness chart.

#### Scenario: Toggle in the header
- **WHEN** the user opens the Dashboard
- **THEN** the range toggle is in the header row with the "Dashboard" title, not in a card

### Requirement: Animated range change
After new range data loads, the fitness chart SHALL animate its visible dates to the new range in under 400 ms (zoom out when growing, in when shrinking), and switch without animation under reduced motion.

#### Scenario: Range grows zooms out
- **WHEN** the user switches from 3 months to 1 year and the data has loaded
- **THEN** the chart zooms out to the last year without a page reload

#### Scenario: Range shrinks zooms in
- **WHEN** the user switches from 1 year to 6 weeks
- **THEN** the chart zooms in to the last 6 weeks

#### Scenario: Reduced motion
- **WHEN** the user prefers reduced motion and picks another range
- **THEN** the chart shows it without animation

### Requirement: Week totals by sport
The Dashboard SHALL show one Monday-Sunday week in a card, by default the last complete week, named "Last week", "This week" or its date range, with total time, distance and load, and those per sport group trained. The totals and each group row SHALL be set like the Planner's active week header: time, distance and load as groups with dividers, the load muted after its divider, in aligned columns. A missing distance SHALL show a dash.

#### Scenario: Last week by default
- **WHEN** the user opens the Dashboard on Wednesday 23 December 2026
- **THEN** the card shows "Last week" with the totals of 14 to 20 December

#### Scenario: Week without training
- **WHEN** the shown week has no activities
- **THEN** it shows zero time and load and "No training"

#### Scenario: Distance by sport
- **WHEN** the week has runs of 10 and 12 km, a trail run of 5 km and a ride of 45 km
- **THEN** All run shows 27 km, All ride 45 km and the total 72 km

#### Scenario: Sport without distance
- **WHEN** the week has a strength session without distance
- **THEN** the Other row shows a dash for distance

#### Scenario: Set like the Planner header
- **WHEN** the week has 5 h 10 min, 98 km and load 320
- **THEN** the totals read 5 h 10 min, 98 km and 320 separated by dividers, 320 muted, aligned with the group rows' columns

### Requirement: Stable week picker
The week button SHALL keep one width for every label so the arrows never move, and the week list SHALL open fully inside the viewport, above the button when there is no room below.

#### Scenario: Arrows stay in place
- **WHEN** the user moves from "Last week" to "30 Nov – 6 Dec" with the previous arrow
- **THEN** both arrows stay in place

#### Scenario: List stays on screen
- **WHEN** the card is near the viewport bottom and the user opens the week list
- **THEN** the whole list is visible

### Requirement: Dashboard refits on resize
On window resize the tiles, cards and charts SHALL refit to the new width.

#### Scenario: Window gets narrower
- **WHEN** the window narrows from 1280 px to 800 px
- **THEN** everything shrinks to fit and nothing extends past the screen

### Requirement: Last activity card
The Dashboard SHALL show a card with the newest activity: name, sport family marker, local date, moving time, distance (omitted if missing) and load, linking as a whole to the activity, with a small activity profile on the right, left of the track thumbnail (line only, family color, no map) when it has GPS.

#### Scenario: Newest activity shown
- **WHEN** the newest activity is "Morning Run" on 20 December 2026 with 52 min, 10.2 km and load 64
- **THEN** the card shows "Morning Run", a run-colored marker, the date, 52 min, 10.2 km and 64

#### Scenario: Card opens the activity
- **WHEN** the user clicks the card
- **THEN** the activity's page opens

#### Scenario: Activity without distance
- **WHEN** the newest activity has no distance
- **THEN** the card shows moving time and load and no distance

#### Scenario: Track thumbnail
- **WHEN** the newest activity has a GPS track
- **THEN** the card shows its profile and, right of it, its line without a map background

#### Scenario: No track
- **WHEN** the newest activity has no GPS track
- **THEN** the card shows its profile on the right and no thumbnail

### Requirement: Month calendar
The Dashboard SHALL show a month calendar card, by default today's month, as 6 Monday-Sunday weeks starting with the week of the 1st. The header SHALL show the month name with previous/next arrows on the left and a Today button on the right. Today SHALL be outlined in the primary color; days outside the month dimmed.

#### Scenario: Current month by default
- **WHEN** the user opens the Dashboard on 21 December 2026
- **THEN** the calendar shows December 2026 starting Monday 30 November, with 21 December outlined in the primary color

#### Scenario: Next month
- **WHEN** December 2026 is shown and the user presses next
- **THEN** January 2027 is shown

#### Scenario: Back to today
- **WHEN** March 2027 is shown and the user presses Today
- **THEN** today's month is shown

#### Scenario: Fixed number of weeks
- **WHEN** February 2027 (4 weeks) or May 2027 (6 weeks) is shown
- **THEN** both show 6 rows

### Requirement: Stable month header
The month name SHALL keep one width for every month so the arrows never move.

#### Scenario: Arrows stay in place
- **WHEN** the user moves from May 2027 to September 2027
- **THEN** both arrows stay in place

### Requirement: Calendar day links
A day with entries SHALL link to the Planner with its week as the active week; an empty day SHALL not be a link.

#### Scenario: Single activity day
- **WHEN** the user clicks 20 December with one activity and no plan
- **THEN** the Planner opens with the week of 14 December active

#### Scenario: Day with plans
- **WHEN** the user clicks 23 December, which has a planned workout
- **THEN** the Planner opens with the week of 21 December active

#### Scenario: Empty day
- **WHEN** a day has no entries
- **THEN** it is not a link

### Requirement: Dashboard widget layout
From 768 px, below the tiles and fitness chart, the Dashboard SHALL show two equal columns: Recovery, Last activity and the week card on the left, the calendar on the right, and below them the Goals card over the full width. Below 768 px they SHALL stack as Recovery, Last activity, week card, calendar, Goals. It SHALL be usable from 360 px without horizontal scrolling.

#### Scenario: Desktop widget columns
- **WHEN** the Dashboard is opened at least 768 px wide
- **THEN** Recovery, Last activity and the week card share the left half and the calendar fills the right

#### Scenario: Goals below the columns
- **WHEN** the Dashboard is opened at least 768 px wide with three active goals
- **THEN** the Goals card spans both columns below them and shows its goals two in a row

#### Scenario: Phone viewport
- **WHEN** the Dashboard is opened 390 px wide
- **THEN** the form tiles share one row above the chart, the cards stack as Recovery, Last activity, week card, calendar, Goals, and nothing scrolls horizontally

#### Scenario: Desktop tile column
- **WHEN** the Dashboard is opened at least 768 px wide
- **THEN** the Fitness, Fatigue and Form tiles are stacked left of the fitness chart

### Requirement: Week picker controls
The week card SHALL offer previous/next arrows and a button showing the selected week that opens a list of recent weeks, newest first, labelled "This week", "Last week" or the date range. Picking an entry or an arrow SHALL load that week; next SHALL be disabled on the current week. The list SHALL be keyboard-operable and close on Escape or an outside click.

#### Scenario: Previous week by arrow
- **WHEN** the card shows last week and the user presses previous
- **THEN** it shows the week before last week

#### Scenario: No week after the current one
- **WHEN** the card shows the current week
- **THEN** the next arrow is disabled

#### Scenario: Pick from the list
- **WHEN** the user picks the fourth entry of the list
- **THEN** the list closes and the card shows the week three weeks before the current one

#### Scenario: Close by keyboard
- **WHEN** the list is open and the user presses Escape
- **THEN** it closes, focus returns to the week button and the week is unchanged

### Requirement: Level widget columns
From 768 px the left column SHALL be as tall as the calendar, the week card filling the space below Last activity, so its height does not depend on the week.

#### Scenario: Week change keeps height
- **WHEN** the user picks a one-sport week after a four-sport week, at least 768 px wide
- **THEN** the week card keeps its height, its bottom level with the calendar's

### Requirement: Week sport groups
The week card SHALL group sports as "All run" (run, trail run), "All ride" (every ride sport, indoor included), "Orienteering", "Padel", "Disc golf" and "Other", listed by load, highest first. Each group SHALL have its own color for its row marker and its segment of a horizontal load bar sized by its share of the week's load.

#### Scenario: Run and trail run together
- **WHEN** a week has a run with load 50 and a trail run with load 30
- **THEN** one "All run" row shows load 80

#### Scenario: Orienteering on its own
- **WHEN** a week has a run and an orienteering session
- **THEN** "All run" and "Orienteering" are separate rows in different colors

#### Scenario: Other sports
- **WHEN** a week has a strength session and a swim
- **THEN** both count in one "Other" row

#### Scenario: Segments by group
- **WHEN** a week has load 300: Run 150, Trail run 30, Ride 120
- **THEN** its bar has an All run segment of 60% and an All ride segment of 40%

### Requirement: Recent weeks only
The week picker SHALL offer the current week and the 4 before it, newest first; previous SHALL be disabled on the oldest.

#### Scenario: Oldest week reached
- **WHEN** the card shows the week 4 weeks before the current one
- **THEN** the previous arrow is disabled

#### Scenario: Week list length
- **WHEN** the user opens the week list
- **THEN** it holds 5 entries, from "This week" to 4 weeks before it

### Requirement: Sport icon on Last activity
The Last activity card SHALL show the sport icon (app-shell / Sport icons) in its family color next to its marker.

#### Scenario: Gravel icon on Last activity
- **WHEN** the newest activity is a `gravel_ride`
- **THEN** the card shows the gravel ride icon in the ride color next to the ride-colored marker

### Requirement: Recovery card
The Dashboard SHALL show a Recovery card from the recovery summary: HRV status with the 7-day HRV average in ms; resting HR as 7-day average in bpm with its whole-number difference to the 60-day mean labelled "vs normal"; last night's sleep duration and score. Missing values SHALL show a dash.

#### Scenario: Recovery shown
- **WHEN** HRV 7-day average is 52 ms within its normal range, resting HR 7-day average 51.6 with 60-day mean 49.4, and sleep 6 h 35 min with score 77
- **THEN** the card shows HRV "52 ms" with "Balanced", Resting HR "52 bpm" with "+2 vs normal", and Sleep "6 h 35 min" with score 77

#### Scenario: Recovery without data
- **WHEN** the summary has no HRV average and no sleep
- **THEN** the HRV and sleep lines show a dash

### Requirement: HRV status
The HRV status SHALL compare the 7-day average with the normal range (60-day mean ± one standard deviation): "Low" below or "High" above in the warning color, "Balanced" inside in the success color, and "No baseline" in the muted color without an average or baseline.

#### Scenario: Low HRV
- **WHEN** the 7-day average is 41 and the baseline 52 with SD 6
- **THEN** the status is "Low" in the warning color

#### Scenario: No baseline yet
- **WHEN** the HRV baseline is null
- **THEN** the status is "No baseline" in the muted color

### Requirement: Sleep score color
The sleep score SHALL be colored success at 80 or more, warning at 60-79, danger below 60.

#### Scenario: Sleep score bands
- **WHEN** the score is 85, 72 or 55
- **THEN** it is in the success, warning or danger color respectively

### Requirement: Resting heart rate change color
The resting HR difference SHALL be in the warning color at +3 or more, muted otherwise.

#### Scenario: Elevated resting heart rate
- **WHEN** the difference to the 60-day mean is +4
- **THEN** it is in the warning color

### Requirement: Calendar day dots
Each day SHALL show one dot per entry in its sport family color: filled per activity, outlined per `planned` workout, muted outlined per `skipped` workout. A fulfilled workout SHALL show only the activity's dot. No sport icon SHALL be shown. Each dot SHALL have an accessible name with the entry's name.

#### Scenario: Done and planned days
- **WHEN** 20 December has one run and 23 December one planned ride
- **THEN** 20 December shows a filled run-colored dot and 23 December an outlined ride-colored dot

#### Scenario: Fulfilled plan shows once
- **WHEN** a planned run on 18 December is fulfilled by a run
- **THEN** 18 December shows one filled run-colored dot

#### Scenario: Single entry shows only its dot
- **WHEN** 20 December has one gravel ride
- **THEN** 20 December shows the ride-colored dot and no sport icon

#### Scenario: Skipped workout
- **WHEN** a workout on 15 December is `skipped`
- **THEN** 15 December shows a muted outlined dot

### Requirement: Settings button on the Dashboard
The Dashboard header SHALL show a gear icon button right of the "Dashboard" title, labelled "Settings" for assistive technology, that opens Settings. It SHALL be a square icon button with a border in the shared button style, vertically centered with the title. It SHALL be shown in every Dashboard state, the empty state included.

#### Scenario: Open Settings
- **WHEN** the user presses the gear next to the Dashboard title
- **THEN** the Settings screen opens at its URL

#### Scenario: Gear in the empty state
- **WHEN** the Dashboard has no activities
- **THEN** the gear button is still shown

#### Scenario: Gear looks like a button
- **WHEN** the Dashboard header is rendered
- **THEN** the gear is a square bordered button in the shared button style, vertically centered with the "Dashboard" title

### Requirement: Recovery card opens Health
The Recovery card SHALL be a clickable card with the shared hover state that opens the Health screen.

#### Scenario: Open Health from the Dashboard
- **WHEN** the user presses the Recovery card
- **THEN** the Health screen opens at `/health`
