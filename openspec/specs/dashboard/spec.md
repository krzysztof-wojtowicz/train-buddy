# dashboard Specification

## Purpose

The start screen: current fitness, fatigue and form with their history and projection, readiness and recovery, the last activity, the next workout, recent weeks per sport, goals and a month calendar.

## Requirements

### Requirement: Current form
The Dashboard SHALL show today's (browser local date) fitness (CTL), fatigue (ATL) and form (TSB) as whole numbers, each in its own tile of the form widget with a marker in its chart color, with its signed whole-number change against 7 days earlier labelled "vs 7d", right of the value or below it when it does not fit. Without a series entry 7 days earlier no change SHALL be shown. The Form tile SHALL also show today's form zone.

#### Scenario: Today's values
- **WHEN** today's entry has CTL 48.6, ATL 61.2 and TSB -12.6
- **THEN** the Dashboard shows Fitness 49, Fatigue 61 and Form -13

#### Scenario: Change against last week
- **WHEN** today's CTL is 48.6 and 7 days earlier it was 45.2
- **THEN** the Fitness tile shows +3

#### Scenario: Change reference shown
- **WHEN** a tile shows a change on a viewport at least 768 px wide
- **THEN** the change is next to the value and labelled "vs 7d"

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
The Dashboard SHALL chart daily CTL, ATL and TSB with daily load bars over 4 weeks, 3 months (default) or 1 year ending today, followed by the projection, in one card with the form tiles above it (the form widget) and without a legend. The range toggle SHALL sit in the Dashboard header next to the title; below 768 px the title and "Today" share the first row and the toggle spans the page below them. Dates SHALL never show a time of day.

#### Scenario: Default range
- **WHEN** the user opens the Dashboard
- **THEN** the past part of the chart covers the last 3 months

#### Scenario: Change range
- **WHEN** the user picks 1 year
- **THEN** the chart shows the last year without a page reload

#### Scenario: Dates without time
- **WHEN** the user hovers a day at any range
- **THEN** the shown date and axis labels contain no time of day

#### Scenario: One widget without legend
- **WHEN** the Dashboard is opened
- **THEN** the three tiles and the chart are in one card and no legend is shown

#### Scenario: Toggle in the header
- **WHEN** the user opens the Dashboard
- **THEN** the range toggle is in the header with the "Dashboard" title, not in a card

#### Scenario: Header on a phone
- **WHEN** the Dashboard is opened on a 402 px viewport
- **THEN** "Today" is in the row of the title and the toggle is below them, as wide as the page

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

### Requirement: Animated range change
After new range data loads, the fitness chart SHALL animate its visible dates to the new range in under 400 ms (zoom out when growing, in when shrinking), and switch without animation under reduced motion.

#### Scenario: Range grows zooms out
- **WHEN** the user switches from 3 months to 1 year and the data has loaded
- **THEN** the chart zooms out to the last year without a page reload

#### Scenario: Range shrinks zooms in
- **WHEN** the user switches from 1 year to 4 weeks
- **THEN** the chart zooms in to the last 4 weeks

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

### Requirement: Dashboard refits on resize
On window resize the tiles, cards and charts SHALL refit to the new width.

#### Scenario: Window gets narrower
- **WHEN** the window narrows from 1280 px to 800 px
- **THEN** everything shrinks to fit and nothing extends past the screen

### Requirement: Last activity card
The Dashboard SHALL show a card with the newest activity, linking as a whole to it: name, sport family marker and sport icon in the family color, local date, moving time, distance (omitted if missing), load, and RPE and feel, or "RPE and feel not set" when both are missing. Its values SHALL follow activity-log / Activity values stay whole. It SHALL show a small activity profile and, with GPS, the track thumbnail (line only, family color, no map).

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
- **THEN** the card shows its profile and its line without a map background

#### Scenario: No track
- **WHEN** the newest activity has no GPS track
- **THEN** the card shows its profile and no thumbnail

#### Scenario: Feedback shown
- **WHEN** the newest activity has RPE 6 and feel 4
- **THEN** the card shows 6/10 and the face of feel 4

#### Scenario: Feedback partly set
- **WHEN** the newest activity has RPE 6 and no feel
- **THEN** the card shows 6/10 only

#### Scenario: Feedback not set
- **WHEN** the newest activity has neither RPE nor feel
- **THEN** the card shows "RPE and feel not set"

#### Scenario: Gravel icon on Last activity
- **WHEN** the newest activity is a `gravel_ride`
- **THEN** the card shows the gravel ride icon in the ride color next to the ride-colored marker

### Requirement: Month calendar
The Dashboard SHALL show a month calendar card, by default today's month, as 6 Monday-Sunday weeks starting with the week of the 1st. The header SHALL show the month name, in one width for every month, with previous/next arrows on the left and a Today button on the right. Today SHALL be outlined in the primary color; days outside the month dimmed.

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

#### Scenario: Arrows stay in place
- **WHEN** the user moves from May 2027 to September 2027
- **THEN** both arrows stay in place

### Requirement: Week picker controls
The week card SHALL offer previous/next arrows and a button naming the selected week that opens a list of the current week and the 4 before it, newest first, labelled "This week", "Last week" or the date range. Picking an entry or an arrow SHALL load that week; the arrows SHALL be disabled at either end. The button SHALL keep one width for every label so the arrows never move. The list SHALL open fully inside the viewport, be keyboard-operable and close on Escape or an outside click.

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

#### Scenario: Arrows stay in place
- **WHEN** the user moves from "Last week" to "30 Nov – 6 Dec" with the previous arrow
- **THEN** both arrows stay in place

#### Scenario: List stays on screen
- **WHEN** the card is near the viewport bottom and the user opens the week list
- **THEN** the whole list is visible

#### Scenario: Oldest week reached
- **WHEN** the card shows the week 4 weeks before the current one
- **THEN** the previous arrow is disabled

#### Scenario: Week list length
- **WHEN** the user opens the week list
- **THEN** it holds 5 entries, from "This week" to 4 weeks before it

### Requirement: Week sport groups
The week card SHALL group sports as "All run" (run, trail run), "All ride" (every ride sport, indoor included), "Orienteering", "Padel", "Disc golf", "Winter" (ice skating, Nordic ski) and "Other", listed by load, highest first. Each group SHALL have its own color for its row marker and its segment of a horizontal load bar sized by its share of the week's load.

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

#### Scenario: Winter sports
- **WHEN** a week has an ice skating and a Nordic ski session
- **THEN** one "Winter" row shows both

### Requirement: Recovery card
The Dashboard SHALL show a Recovery card that opens the Health screen. Its main figure SHALL be the readiness gauge (readiness / Readiness gauge). Beside it SHALL be HRV in ms, resting HR in bpm and sleep duration in one layout, as three columns in a wide card and three lines in a narrow one: the newest value, the 7-day average, and its state: the HRV status, the whole-number resting HR difference to the 60-day mean labelled "vs normal", and the sleep score. Missing values SHALL show a dash.

#### Scenario: Recovery shown
- **WHEN** last night had HRV 55, resting HR 50 and 6 h 35 min of sleep with score 77, and the 7-day averages are 52 ms within the normal range, 51.6 bpm with 60-day mean 49.4, and 7 h 10 min
- **THEN** the card shows HRV "55 ms", "7-day avg 52" and "Balanced", Resting HR "50 bpm", "7-day avg 52" and "+2 vs normal", and Sleep "6 h 35 min", "7-day avg 7 h 10 min" and score 77

#### Scenario: Recovery without data
- **WHEN** the summary has no HRV and no sleep
- **THEN** the HRV and sleep lines show a dash

#### Scenario: Open Health from the Dashboard
- **WHEN** the user presses the Recovery card
- **THEN** the Health screen opens at `/health`

#### Scenario: Score shown
- **WHEN** readiness is 79
- **THEN** the card shows 79 and "Ready"

#### Scenario: Provisional
- **WHEN** readiness is 68 without an HRV range
- **THEN** the card shows 68, "Moderate" and "Provisional"

#### Scenario: Layout by width
- **WHEN** the card is shown on a 1512 px and on a 402 px viewport
- **THEN** the gauge and the three metrics are four equal columns on the first, and the gauge is left of three lines on the second

#### Scenario: Readiness unavailable
- **WHEN** the readiness request fails
- **THEN** the card still shows HRV, resting HR and sleep

### Requirement: HRV status
The HRV status SHALL compare the 7-day average with the HRV range (Garmin's balanced range when known, else the 60-day mean ± one standard deviation): "Low" below or "High" above in the warning color, "Balanced" inside in the success color, and "No baseline" in the muted color without an average or range.

#### Scenario: Low HRV
- **WHEN** the 7-day average is 41 and the baseline 52 with SD 6
- **THEN** the status is "Low" in the warning color

#### Scenario: No baseline yet
- **WHEN** there is no HRV range
- **THEN** the status is "No baseline" in the muted color

### Requirement: Recovery colors
The sleep score SHALL be colored success at 80 or more, warning at 60-79 and danger below 60. The resting HR difference SHALL be in the warning color at +3 or more, muted otherwise.

#### Scenario: Sleep score bands
- **WHEN** the score is 85, 72 or 55
- **THEN** it is in the success, warning or danger color respectively

#### Scenario: Elevated resting heart rate
- **WHEN** the difference to the 60-day mean is +4
- **THEN** it is in the warning color

### Requirement: Calendar day dots
Each day SHALL show one dot per entry in its sport family color: filled per activity, outlined per `planned` workout, muted outlined per `skipped` workout. A day with more than 3 entries SHALL show 2 dots and the number of the others ("+2"). A fulfilled workout SHALL show only the activity's dot. No sport icon SHALL be shown. Each dot SHALL have an accessible name with the entry's name.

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

#### Scenario: Busy day
- **WHEN** 20 December has five entries
- **THEN** it shows two dots and "+3"

### Requirement: Projected form on the chart
The fitness chart SHALL continue CTL, ATL and TSB for the 14 days after today as dashed lines in the series colors, joined to today's values, for every range. The projection SHALL count planned workouts by their estimated load and days without a plan as no load. When the plan cannot be loaded, the chart SHALL be shown without a projection.

#### Scenario: Two weeks ahead
- **WHEN** the Dashboard is opened on 27 December 2026
- **THEN** solid lines end on 27 December and dashed lines run to 10 January 2027

#### Scenario: Planned load counts
- **WHEN** a workout with load 80 is planned for tomorrow
- **THEN** the projected fatigue of tomorrow is higher than without it

#### Scenario: Nothing planned
- **WHEN** no workout is planned in the next 14 days
- **THEN** projected fitness falls every day

#### Scenario: Plan unavailable
- **WHEN** the plan request fails
- **THEN** the chart shows the past only and the tiles show today

### Requirement: Chart hover drives the tiles
While a day of the fitness chart is hovered or picked with a finger, the tiles SHALL show that day's values, changes against 7 days earlier and form zone, and a line above the chart SHALL show its date and load. Values of a projected day SHALL be in italics and its load named planned. Without a hovered day the tiles SHALL show today. The tiles SHALL NOT change size or position while values change.

#### Scenario: Hover a past day
- **WHEN** the user hovers 16 December with CTL 45.2, ATL 50.4, TSB -5.2 and load 84
- **THEN** the tiles show 45, 50 and -5, and the line shows "Wed 16 Dec" and load 84

#### Scenario: Hover a projected day
- **WHEN** the user hovers a day after today
- **THEN** the tiles show its projected values in italics and the line shows its planned load

#### Scenario: Pointer leaves the chart
- **WHEN** the pointer leaves the chart
- **THEN** the tiles show today's values again

#### Scenario: No day a week earlier
- **WHEN** the user hovers the third day of the range
- **THEN** the tiles show its values without a change

#### Scenario: Finger on the chart
- **WHEN** the user drags a finger to 16 December, lifts it and then presses outside the chart
- **THEN** the tiles show that day until the press outside, and today's values after it

### Requirement: Calendar week links
Each week row of the calendar SHALL be one link that opens the Planner with that week active, wherever in the row it is pressed and whether or not the week has entries. The row SHALL show one shared hover state and have an accessible name with its start date.

#### Scenario: Press an empty day
- **WHEN** the user presses 24 December, a day without entries
- **THEN** the Planner opens with the week of 21 December active

#### Scenario: Week without entries
- **WHEN** the user presses a week without activities, plans or events
- **THEN** the Planner opens with that week active

#### Scenario: Hover a week
- **WHEN** the pointer is over any day
- **THEN** its whole week row is highlighted

### Requirement: Calendar event ribbons
The calendar SHALL show each season event as a thin ribbon in its event color across its days, continued on every week row it overlaps, without a visible name. Overlapping events SHALL be layered as in the Planner. Each ribbon SHALL have an accessible name with the event's name. When events cannot be loaded, the calendar SHALL be shown without ribbons.

#### Scenario: Event across two weeks
- **WHEN** a camp runs from Friday 18 to Tuesday 22 December
- **THEN** a camp-colored ribbon covers Friday to Sunday in one row and Monday and Tuesday in the next

#### Scenario: No visible name
- **WHEN** a race "City Half" is on 20 December
- **THEN** 20 December shows a race-colored ribbon without text, named "City Half" for assistive technology

#### Scenario: Events unavailable
- **WHEN** the events request fails
- **THEN** the calendar shows its dots and no ribbons

### Requirement: Next workout card
The Dashboard SHALL show a Next workout card with the first `planned` workout from today to the end of the second week after the current one: name, sport icon in its family color, date ("Today", "Tomorrow" or the date), planned duration and load when known, and its workout profile. The card SHALL open the Planner at its week. Without such a workout it SHALL say "Nothing planned".

#### Scenario: Workout today
- **WHEN** today has a planned run "Tempo" of 60 min and load 70 that is not done
- **THEN** the card shows "Tempo", the run icon, "Today", 60 min, 70 and its profile

#### Scenario: Today's workout is done
- **WHEN** today's planned workout is done and a ride is planned tomorrow
- **THEN** the card shows the ride with "Tomorrow"

#### Scenario: Open the plan
- **WHEN** the user presses the card
- **THEN** the Planner opens with the week of the workout active

#### Scenario: Workout without steps
- **WHEN** the next workout has no steps
- **THEN** the card shows its name and date without duration, load and profile

#### Scenario: Nothing planned
- **WHEN** no workout is planned in that time
- **THEN** the card says "Nothing planned" and opens the Planner

### Requirement: Dashboard column layout
From 1024 px the Dashboard SHALL have a wide left column with the form widget, Recovery, Last activity and Next workout side by side, and the week card, and a narrow right column with the compact calendar and below it the Goals card. Below 1024 px everything SHALL stack in that order, left column first; Last activity and Next workout SHALL stay side by side from 768 px. It SHALL be usable from 360 px without horizontal scrolling.

#### Scenario: Calendar beside the form widget
- **WHEN** the Dashboard is opened 1280 px wide
- **THEN** the calendar is right of the form widget and narrower than it

#### Scenario: Goals in the right column
- **WHEN** the Dashboard is opened 1280 px wide with three active goals
- **THEN** the goals are listed one below another under the calendar

#### Scenario: Tablet viewport
- **WHEN** the Dashboard is opened 800 px wide
- **THEN** the cards are in one column, with Last activity and Next workout sharing a row

#### Scenario: Stacked on a phone
- **WHEN** the Dashboard is opened 390 px wide
- **THEN** the cards stack as form widget, Recovery, Last activity, Next workout, week card, calendar, Goals, the three tiles share one row, and nothing scrolls horizontally

### Requirement: Calendar keeps its size while loading
Changing the month SHALL NOT change the height of the calendar card or of any week row, whatever the number of entries. The former content SHALL stay until the new month arrives, without placeholders.

#### Scenario: Next month
- **WHEN** the user presses next
- **THEN** every week row keeps its height before, during and after loading

#### Scenario: Busy day
- **WHEN** a day has five entries
- **THEN** its row is as high as a row without entries

### Requirement: Equal column heights
From 1024 px the form widget and the calendar SHALL have one height, and the Goals card SHALL end with the left column and scroll inside, without a visible scrollbar. Below 1024 px the Goals card SHALL have its full height.

#### Scenario: One height in the first row
- **WHEN** the Dashboard is opened 1280 px wide
- **THEN** the form widget and the calendar start and end at the same height

#### Scenario: Many goals
- **WHEN** the Dashboard is opened 1280 px wide with twelve goals
- **THEN** the Goals card ends where the left column ends, its list scrolls and no scrollbar takes width

#### Scenario: Many goals on a phone
- **WHEN** the Dashboard is opened 390 px wide with twelve goals
- **THEN** all goals are shown without an inner scroll

### Requirement: Open Today from the Dashboard
The Dashboard header SHALL have a "Today" button that opens the Today screen, marked while today has no check-in.

#### Scenario: Check-in open
- **WHEN** today has no check-in
- **THEN** the button is marked and its accessible name says the check-in is open

#### Scenario: Check-in done
- **WHEN** today has a check-in
- **THEN** the button is not marked

### Requirement: Header stays in place while loading
The title, the "Today" button and the range toggle SHALL be in their final place from the first paint and SHALL NOT move when data arrives.

#### Scenario: Dashboard loads
- **WHEN** the Dashboard is opened on a 402 px viewport and its data arrives
- **THEN** the "Today" button and the range toggle have the same position before and after

### Requirement: Activity card layout
An activity card SHALL place its profile and track thumbnail by its own width. In a card narrower than 34rem the thumbnail SHALL be on the right beside the date and the profile SHALL span the card below the values; from 34rem the profile and then the thumbnail SHALL be on the right of the text.

#### Scenario: Narrow card
- **WHEN** the card of an activity with GPS is narrower than 34rem
- **THEN** the thumbnail is beside the date and the profile spans the card below the values

#### Scenario: Wide card
- **WHEN** the same card is at least 34rem wide
- **THEN** the profile and then the thumbnail are on the right of the text
