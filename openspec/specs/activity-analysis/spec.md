# activity-analysis Specification

## Purpose

Detailed analysis of one activity below its summary: combined stream chart, time in zones, laps and per-metric charts (cadence, GAP, running dynamics), plus the zones and laps APIs.

## Requirements

### Requirement: Combined stream chart
The detail screen SHALL show one chart overlaying heart rate (red), speed or pace (blue), power (purple) and elevation (green), each on its own scale, in a section separated from the content above and from the widgets below by horizontal rules. Run-family sports SHALL show pace (min/km, faster at the top) instead of speed (km/h). A metric whose channel is missing SHALL not be offered.

#### Scenario: Ride with all channels
- **WHEN** the detail of a ride with heart rate, speed, power and altitude is shown
- **THEN** the chart offers heart rate, speed, power and elevation

#### Scenario: Pace for a run
- **WHEN** the detail of a run is shown
- **THEN** the chart offers pace in min/km instead of speed, faster pace higher

#### Scenario: Metric without channel not offered
- **WHEN** the detail of a run without power is shown
- **THEN** no power metric and no power toggle are offered

### Requirement: Metric toggles
Each offered metric SHALL have a toggle in its color, on the left of the row whose right side holds the time/distance toggle. Heart rate and speed or pace SHALL be on by default, power and elevation off. Toggling SHALL not reload the page. The speed toggle SHALL show speed with one decimal.

#### Scenario: Default metrics
- **WHEN** the detail of a ride with heart rate, speed, power and altitude is opened
- **THEN** heart rate and speed are drawn, power and elevation are not

#### Scenario: Turn a metric on
- **WHEN** the user switches on elevation
- **THEN** elevation is drawn without a reload

#### Scenario: Turn a metric off
- **WHEN** the user switches off heart rate
- **THEN** heart rate is no longer drawn and the other metrics stay

#### Scenario: Chip width stays stable
- **WHEN** the user hovers the chart while a toggle is on
- **THEN** the toggle has reserved room for the cursor value and its width does not change

#### Scenario: Speed with one decimal
- **WHEN** the user hovers a point where the speed is 27.346 km/h
- **THEN** the speed toggle shows 27.3

### Requirement: Readable value axes
The combined chart SHALL label at most two value axes, the first shown metric on the left and the second on the right, labels in the metric's color. Further metrics SHALL have no axis labels; their values appear under the cursor.

#### Scenario: Two metrics shown
- **WHEN** heart rate and pace are shown
- **THEN** the left axis is in bpm in red and the right in min/km in blue

#### Scenario: Four metrics shown
- **WHEN** all four metrics are shown
- **THEN** only two axes are labeled and hovering shows all four values

### Requirement: Time or distance axis
The combined and per-metric charts SHALL share an x axis switchable between moving time (pauses over 10 s cut out) and distance, via a segmented toggle whose marker slides. Switching SHALL keep the scroll position. Without a distance channel only time SHALL be offered.

#### Scenario: Switch to distance
- **WHEN** the user picks Distance
- **THEN** the combined chart and every per-metric chart plot against distance in km

#### Scenario: Switch keeps the scroll position
- **WHEN** the user has scrolled down to the chart and picks Distance
- **THEN** the page stays at the same scroll position

#### Scenario: Paused periods cut out
- **WHEN** an activity paused for 15 minutes mid-way is shown over time
- **THEN** the time axis continues directly across the pause without a 15-minute gap

#### Scenario: No distance channel
- **WHEN** an indoor strength session without distance is shown
- **THEN** no axis toggle is offered and the charts use moving time

### Requirement: Charts synchronized with the map
Hovering or touching a point in any chart SHALL show the values at that point in every chart and mark the recorded position on the map.

#### Scenario: Hover synchronizes charts and map
- **WHEN** the user hovers a point in the combined chart of an activity with GPS
- **THEN** every per-metric chart shows its value there and the map marks the position

#### Scenario: Drag a finger along a chart
- **WHEN** the user drags a finger sideways on the combined chart
- **THEN** the other charts and the map position follow the finger

### Requirement: Zones API
The detail API SHALL return time in heart-rate, power and pace zones as the source reports them, each zone with number, bounds and seconds. A zone kind the source does not report SHALL be absent.

#### Scenario: Heart-rate zones of a run
- **WHEN** the source reports heart-rate zone bounds and times for a run
- **THEN** the response holds each zone with its bpm bounds and seconds

#### Scenario: No power zones without power
- **WHEN** a client requests a run without power
- **THEN** the response holds no power zones

### Requirement: Zones on the detail screen
Each zone kind the activity has SHALL be shown as a card in the same card and heading style as the laps and per-metric charts, with one horizontal bar per reported zone showing bounds, time and share of the total.

#### Scenario: Heart-rate zones shown
- **WHEN** a run has 20 min in zone 2 of 50 min total
- **THEN** the zone 2 bar shows 20:00 and 40 %

#### Scenario: Activity without zones
- **WHEN** an activity has no zone times
- **THEN** no zone section is shown

### Requirement: Laps API
The detail API SHALL return the device segments (the laps of the original FIT file in order, with number, start offset, elapsed and moving time, distance, average speed, average and max heart rate, average power, cadence and elevation gain where recorded) and the detected segments, each with type, correction flag, intensity and zone, and the plan match score or none. Without a FIT file there SHALL be no device segments.

#### Scenario: Run with three laps
- **WHEN** a run's FIT file holds three laps
- **THEN** the response holds three device segments in order with distance, times, averages and type, and the detected segments

#### Scenario: No FIT file
- **WHEN** the original file is a GPX file or missing
- **THEN** the response holds no device segments and holds the detected segments

#### Scenario: Plan match in the detail
- **WHEN** the activity fulfils a workout with an approximate score of 87
- **THEN** the response holds score 87, approximate

### Requirement: Per-metric charts
Below zones and laps, the detail screen SHALL show a small chart for each channel the recording has among: cadence, and for run-family sports only grade-adjusted pace, ground contact time, ground contact balance, vertical oscillation, vertical ratio and stride length. Each chart SHALL be headed by its name and its activity average, or its cursor value while hovering.

#### Scenario: Run with running dynamics
- **WHEN** a run recorded with running dynamics is shown
- **THEN** charts for cadence, GAP, ground contact time, ground contact balance, vertical oscillation, vertical ratio and stride length are shown, each with its average

#### Scenario: Ride shows cadence only
- **WHEN** a ride whose recording has cadence and step length channels is shown
- **THEN** only the cadence chart is shown

#### Scenario: Nothing to show
- **WHEN** an activity has none of these channels
- **THEN** no per-metric chart section is shown

### Requirement: Per-metric chart style
GAP SHALL be drawn as a line in the pace color; the others as dots: cadence orange, stride length in its own color, running dynamics in their quality-band colors. Charts SHALL be wide enough for the heading on one line: one column on narrow screens, at most three, each set apart from its neighbors.

#### Scenario: Dots and lines
- **WHEN** a run with running dynamics is shown
- **THEN** GAP is a line in the pace color and cadence (orange), stride length and running dynamics are dots

#### Scenario: Heading stays on one line
- **WHEN** the user hovers a ground contact time chart on a 360 px viewport and the value changes from 244 ms to 1012 ms
- **THEN** the heading stays on one line and the page does not move

### Requirement: Running dynamics quality bands
Running dynamics samples SHALL be colored by Garmin Connect band:

| Metric | Purple (excellent) | Blue (good) | Green (average) | Orange (fair) | Red (poor) |
|---|---|---|---|---|---|
| Ground contact time, ms | below 218 | below 249 | below 278 | up to 308 | above |
| Vertical oscillation, cm | below 6.4 | below 8.2 | below 9.8 | up to 11.5 | above |
| Vertical ratio, % | below 6.1 | below 7.5 | below 8.7 | up to 10.1 | above |

#### Scenario: Ground contact time bands
- **WHEN** samples are 210, 230, 260, 300 and 320 ms
- **THEN** they are purple, blue, green, orange and red

#### Scenario: Band limits
- **WHEN** vertical oscillation samples are 6.4, 8.2, 9.7, 9.8 and 11.5 cm
- **THEN** they are blue, green, green, orange and orange

#### Scenario: Vertical ratio bands
- **WHEN** vertical ratio samples are 6.0, 7.4, 8.6, 10.1 and 10.2 %
- **THEN** they are purple, blue, green, orange and red

### Requirement: Ground contact balance bands
Ground contact balance (% left) SHALL be green from 49.3 to 50.7, orange elsewhere within 47.9 to 52.2, and red outside it.

#### Scenario: Balance bands
- **WHEN** samples are 50.0, 48.5 and 53.0 % left
- **THEN** they are green, orange and red

### Requirement: Charts need the recording
The combined and per-metric charts SHALL be shown only when streams are available; otherwise the detail SHALL say the recording is not downloaded yet or does not exist, and still show zones and laps if present.

#### Scenario: Details not downloaded yet
- **WHEN** an activity whose details are pending is shown
- **THEN** the summary is shown with a note that the recording is not downloaded yet, and no map or charts

### Requirement: Laps card on the detail screen
Every activity SHALL show a laps card under a "Laps" heading, set apart from the zones: the activity profile of the shown source, then a table of its segments with number, type chip, duration, distance, pace (run family) or speed, average heart rate, and average power when any segment has power. A toggle right of the heading SHALL offer Plan (with a plan comparison), Device and Detected where present, the first chosen on opening; with one option none is shown.

#### Scenario: Laps shown
- **WHEN** a run with five laps is shown
- **THEN** a table lists five laps with type, duration, distance, pace and average heart rate, and Device is chosen

#### Scenario: Single lap still shown
- **WHEN** an activity has one lap
- **THEN** the laps card shows that lap, and the toggle when detected segments exist

#### Scenario: No laps shows detected
- **WHEN** an activity without laps has 3 detected segments
- **THEN** the laps card shows those 3 segments and no toggle

#### Scenario: Switch to detected
- **WHEN** the user picks Detected on a run with five laps and 7 detected segments
- **THEN** the table and the profile show the 7 detected segments

#### Scenario: Lap row highlight
- **WHEN** the user hovers a lap
- **THEN** its whole row is highlighted

#### Scenario: Zones and laps apart
- **WHEN** a run with heart-rate zones and five laps is shown
- **THEN** the zone bars (each percentage right after its bar) are under "Heart rate zones" and the laps table, in its own bordered card, under a separate "Laps" heading

#### Scenario: Plan chosen on opening
- **WHEN** a run that fulfils a workout with steps and has five laps is opened
- **THEN** the toggle offers Plan, Device and Detected, and Plan is chosen

#### Scenario: No plan option without a comparison
- **WHEN** an activity fulfils no workout
- **THEN** the toggle offers only Device and Detected

### Requirement: Segment type chips
Each segment row SHALL show its type as a chip tinted in the type's step color, with its text on one line and no colored side bar, in the style of the zone cells on Stats: Warm up, Interval, Rest, Cool down or Other, with the zone ("Z4") after it when known. Pressing the chip SHALL open a picker of the five types and "Auto"; picking a type sets the correction, "Auto" clears it. A corrected chip SHALL be marked as corrected.

#### Scenario: Chips of an interval run
- **WHEN** the laps card shows a warm-up lap and an interval lap at zone 5
- **THEN** the rows show "Warm up" and "Interval Z5" chips in their step colors

#### Scenario: Correct a type
- **WHEN** the user presses the chip of lap 3 and picks Interval
- **THEN** lap 3 shows a corrected "Interval" chip and the profile redraws it as an interval

#### Scenario: Back to auto
- **WHEN** the user picks Auto on a corrected chip
- **THEN** the chip shows the computed type, not marked as corrected

### Requirement: Plan match on the detail screen
An activity with a plan match score SHALL show "Plan match n%" ("~n%" when approximate) in the laps card heading, with the planned workout's name in its title.

#### Scenario: Match shown
- **WHEN** a ride fulfils "4x8 threshold" with a paired score of 92
- **THEN** the laps card heading shows "Plan match 92%"

#### Scenario: No match
- **WHEN** an activity fulfils no workout
- **THEN** no plan match is shown

### Requirement: Lap boundaries on the combined chart
The combined stream chart SHALL draw a thin vertical line at the start of each segment of the source chosen in the laps card except the first, on the time and on the distance axis alike. Hovering a row of the laps card SHALL also shade that segment's span on the chart, on either axis, until the pointer leaves the row.

#### Scenario: Lines at laps
- **WHEN** a run with five laps is shown with Device chosen
- **THEN** the combined chart shows four vertical lines at the lap starts

#### Scenario: Lines follow the toggle
- **WHEN** the user picks Detected with 7 detected segments
- **THEN** the chart shows six lines at the detected segment starts

#### Scenario: One segment, no line
- **WHEN** an easy run has one detected segment and no laps
- **THEN** the chart shows no lap lines

#### Scenario: Hovered lap shaded on the chart
- **WHEN** the user hovers the third lap of a run with five laps
- **THEN** the combined chart shades the span from the third lap's start to the fourth lap's start, and the shade goes away when the pointer leaves the row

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

### Requirement: Plan view in the laps card
The Plan view SHALL show the planned workout profile above the done profile of the paired source (when approximate: device, else detected), both scaled to one time axis, without a line comparing planned and done totals.

#### Scenario: Two profiles on one axis
- **WHEN** a 60 min workout is done in 66 min
- **THEN** the planned profile spans 60/66 of the width of the done profile

#### Scenario: No totals line
- **WHEN** the Plan view of a run with a plan of 1:05 and load 62 is shown
- **THEN** no "Planned" or "Done" totals text is shown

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

### Requirement: Approximate plan view
Without a paired source, the Plan view SHALL show the profiles with the note "Laps do not follow the plan steps", and no step table.

#### Scenario: Laps differ from steps
- **WHEN** the comparison has no paired source
- **THEN** the Plan view shows both profiles and the note, and no table

### Requirement: Charts draw themselves
When an activity is shown, the lines of the combined and per-metric charts SHALL be revealed from left to right in under 1.2 s, once, together with the track. Toggling a metric or the axis SHALL NOT repeat it. Under reduced motion they SHALL be complete at once.

#### Scenario: Open an activity
- **WHEN** an activity with a recording is shown
- **THEN** its charts appear from left to right

#### Scenario: Toggle a metric
- **WHEN** the user turns on Power
- **THEN** the chart shows it without being drawn again

#### Scenario: Reduced motion
- **WHEN** the user prefers reduced motion
- **THEN** the charts are complete at once

### Requirement: Zones beside wider laps
When the page content is at least 960 px wide, the laps card SHALL take about two thirds of the row on the left and the zones about one third on the right. Below that they SHALL be stacked, each as wide as the page content.

#### Scenario: Desktop
- **WHEN** an activity is shown 1280 px wide
- **THEN** the laps card is about twice as wide as the zone cards

#### Scenario: Plan view on a phone
- **WHEN** the Plan view of an activity with power is shown 360 px wide
- **THEN** zones and laps fit the screen and nothing scrolls horizontally

### Requirement: Plan steps on a phone
In a card up to 480 px wide the plan step table SHALL show length and target under the step chip and leave out the average power.

#### Scenario: Narrow step row
- **WHEN** a step of 5:00 at 250-265 W is shown 390 px wide
- **THEN** "5:00" and "250-265w" are under its chip and the row holds time, heart rate, speed and score

### Requirement: Lap rows on a touch screen
On a touch screen, pressing a row of the laps card SHALL highlight it and shade its segment on the combined chart until the same row or another one is pressed. Scrolling over rows SHALL NOT highlight them.

#### Scenario: Press a lap
- **WHEN** the user presses the third lap and then the fourth
- **THEN** the third segment is shaded, then only the fourth

#### Scenario: Press again
- **WHEN** the user presses the highlighted lap again
- **THEN** no segment is shaded

### Requirement: Laps under the chart
The laps card SHALL come directly after the combined chart and before the zones at every width, so that a lap and its span on the chart can be read together.

#### Scenario: Phone on its side
- **WHEN** an activity with laps and zones is shown on an 874 x 402 px viewport
- **THEN** chart, laps and zones follow each other in one column, each as wide as the page content

#### Scenario: Order on a desktop
- **WHEN** the activity is shown on a 1512 px viewport
- **THEN** the laps card is on the left and the zones are on the right, both below the chart

### Requirement: Lap rows fit their card
The laps card and the zone cards SHALL lay out by their own width, not the screen's: at any card width from 320 px no text SHALL overlap another, be cut, wrap inside a value or leave the card. When a row does not fit on one line, its pace or speed, heart rate and power SHALL move to a second, muted line under time and distance.

#### Scenario: Wide card
- **WHEN** laps with power are shown in a card 700 px wide
- **THEN** each lap is one line with all its values, aligned in columns

#### Scenario: Narrow card
- **WHEN** the same laps are shown in a card 370 px wide
- **THEN** each lap has number, type chip, time and distance on the first line and pace, heart rate and power on the second

#### Scenario: Narrow zone card
- **WHEN** heart-rate zones are shown in a card 260 px wide
- **THEN** bounds, bar, percentage and time do not overlap
