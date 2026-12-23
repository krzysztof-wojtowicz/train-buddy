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
Ground contact time, vertical oscillation and vertical ratio samples SHALL be colored by Garmin Connect band: purple (excellent), blue (good), green (average), orange (fair), red (poor). Ground contact time SHALL be purple below 218 ms, blue below 249, green below 278, orange up to 308, red above.

#### Scenario: Ground contact time bands
- **WHEN** samples are 210, 230, 260, 300 and 320 ms
- **THEN** they are purple, blue, green, orange and red

### Requirement: Vertical oscillation and ratio bands
Vertical oscillation SHALL be purple below 6.4 cm, blue below 8.2, green below 9.8, orange up to 11.5, red above. Vertical ratio SHALL be purple below 6.1 %, blue below 7.5, green below 8.7, orange up to 10.1, red above.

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
Every activity SHALL show a laps card under a "Laps" heading, set apart from the zones: the activity profile of the shown source, then a table of its segments with number, type chip, duration, distance, pace (run family) or speed, average heart rate, and average power when any segment has power. With both sources a Device / Detected toggle SHALL sit on the right of the heading, Device chosen on opening; with one source no toggle is shown.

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

### Requirement: Segment type chips
Each segment row SHALL show its type as a chip in the type's step color: Warm up, Interval, Steady, Rest, Cool down or Other, with the zone ("Z4") after it when known. Pressing the chip SHALL open a picker of the six types and "Auto"; picking a type sets the correction, "Auto" clears it. A corrected chip SHALL be marked as corrected.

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
