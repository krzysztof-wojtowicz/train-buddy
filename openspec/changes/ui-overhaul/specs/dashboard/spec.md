# Spec Delta

## ADDED Requirements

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
While a day of the fitness chart is hovered, the tiles SHALL show that day's values, changes against 7 days earlier and form zone, and a line above the chart SHALL show its date and load. Values of a projected day SHALL be in italics and its load named planned. Without a hovered day the tiles SHALL show today. The tiles SHALL NOT change size or position while values change.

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

### Requirement: Animated backdrop
Behind the Dashboard a dark gradient in the palette colors SHALL move slowly, and the cards SHALL be slightly translucent so that it shows through. It SHALL NOT react to input, SHALL be hidden from assistive technology and SHALL stand still under reduced motion. Text on cards SHALL keep the contrast of the dark theme (app-shell / Dark theme). Other pages SHALL have no backdrop.

#### Scenario: Backdrop on the Dashboard
- **WHEN** the Dashboard is shown
- **THEN** a moving gradient is behind the cards and shows through them

#### Scenario: Other pages
- **WHEN** the user opens the Planner
- **THEN** the background is plain and cards are opaque

#### Scenario: Reduced motion backdrop
- **WHEN** the user prefers reduced motion
- **THEN** the gradient stands still

#### Scenario: Contrast on the backdrop
- **WHEN** muted text is on a translucent card over the brightest part of the gradient
- **THEN** its contrast is at least 4.5:1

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

## MODIFIED Requirements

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

### Requirement: Fitness chart
The Dashboard SHALL chart daily CTL, ATL and TSB with daily load bars over 6 weeks, 3 months (default) or 1 year ending today, followed by the projection, in one card with the form tiles above it (the form widget) and without a legend. Dates SHALL never show a time of day.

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

### Requirement: Last activity card
The Dashboard SHALL show a card with the newest activity: name, sport family marker, local date, moving time, distance (omitted if missing), load, and RPE and feel, or "RPE and feel not set" when both are missing, linking as a whole to the activity, with a small activity profile on the right, left of the track thumbnail (line only, family color, no map) when it has GPS.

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

#### Scenario: Feedback shown
- **WHEN** the newest activity has RPE 6 and feel 4
- **THEN** the card shows 6/10 and the face of feel 4

#### Scenario: Feedback partly set
- **WHEN** the newest activity has RPE 6 and no feel
- **THEN** the card shows 6/10 only

#### Scenario: Feedback not set
- **WHEN** the newest activity has neither RPE nor feel
- **THEN** the card shows "RPE and feel not set"

## REMOVED Requirements

### Requirement: Settings button on the Dashboard
**Reason**: Settings is a navigation destination again.
**Migration**: Open Settings from the navigation (app-shell / Icon navigation).

### Requirement: Calendar day links
**Reason**: A press anywhere in a week opens that week.
**Migration**: See "Calendar week links".

### Requirement: Level widget columns
**Reason**: The new columns hold different cards; equal heights are no longer a goal.
**Migration**: None.

### Requirement: Dashboard widget layout
**Reason**: The widgets are regrouped into a wide and a narrow column.
**Migration**: See "Dashboard column layout".
