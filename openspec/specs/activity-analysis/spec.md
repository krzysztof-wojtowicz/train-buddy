# activity-analysis Specification

## Purpose

Shows the detailed analysis of one recorded activity below its summary: a combined stream chart, time in zones, laps and per-metric charts for cadence, GAP and running dynamics, plus the APIs that serve zones and laps.

## Requirements

### Requirement: Combined stream chart
The detail screen SHALL show one chart that overlays heart rate (red), speed or pace (blue), power and elevation (green), each on its own value scale, in a section separated from the content above by a horizontal rule. Pace (min/km, faster at the top) SHALL replace speed (km/h) for run-family sports. A metric whose channel the recording lacks SHALL not be offered.

#### Scenario: Ride with all channels
- **WHEN** the detail of a ride with heart rate, speed, power and altitude channels is shown
- **THEN** the combined chart offers heart rate, speed, power and elevation

#### Scenario: Pace for a run
- **WHEN** the detail of a run is shown
- **THEN** the combined chart offers pace in min/km instead of speed, with faster pace higher on the chart

#### Scenario: Metric without channel not offered
- **WHEN** the detail of a run without power is shown
- **THEN** the combined chart offers no power metric and no power toggle

### Requirement: Metric toggles
Each offered metric of the combined chart SHALL have a toggle in its color, on the left of the row that holds the time or distance toggle on its right. Heart rate and speed or pace SHALL be shown by default; power and elevation SHALL be hidden by default. Toggling a metric SHALL show or hide it without a page reload. The speed toggle SHALL show speed with one decimal.

#### Scenario: Default metrics
- **WHEN** the detail of a ride with heart rate, speed, power and altitude is opened
- **THEN** heart rate and speed are drawn and power and elevation are not

#### Scenario: Turn a metric on
- **WHEN** the user switches on the elevation toggle
- **THEN** elevation is drawn in the chart without a page reload

#### Scenario: Turn a metric off
- **WHEN** the user switches off the heart rate toggle
- **THEN** heart rate is no longer drawn and the other shown metrics stay

#### Scenario: Chip width stays stable
- **WHEN** the user hovers the chart while a metric toggle is on
- **THEN** the toggle has reserved room for the value under the cursor and its width does not change

#### Scenario: Speed with one decimal
- **WHEN** the user hovers a point of a ride where the speed is 27.346 km/h
- **THEN** the speed toggle shows 27.3

### Requirement: Readable value axes
The combined chart SHALL label at most two value axes: the first shown metric on the left and the second on the right, each axis's labels in its metric's color. Further shown metrics SHALL have no axis labels; their values SHALL appear under the cursor.

#### Scenario: Two metrics shown
- **WHEN** heart rate and pace are shown
- **THEN** the left axis is labeled in bpm in red and the right axis in min/km in blue

#### Scenario: Four metrics shown
- **WHEN** heart rate, speed, power and elevation are all shown
- **THEN** only two value axes are labeled, and hovering a point shows all four values at that point

### Requirement: Time or distance axis
The combined chart and the per-metric charts SHALL share an x axis that the user switches between moving time (pauses longer than 10 s cut out) and distance, with a segmented toggle whose marker slides to the chosen option. Switching SHALL keep the page's scroll position. Without a distance channel only time SHALL be offered.

#### Scenario: Switch to distance
- **WHEN** the user picks Distance on the axis toggle
- **THEN** the combined chart and every per-metric chart plot their values against distance in km

#### Scenario: Switch keeps the scroll position
- **WHEN** the user has scrolled down to the combined chart and picks Distance
- **THEN** the page stays at the same scroll position

#### Scenario: Paused periods cut out
- **WHEN** the detail of an activity that was paused for 15 minutes mid-way is shown over time
- **THEN** the time axis continues directly from before the pause to after it, without a 15-minute gap

#### Scenario: No distance channel
- **WHEN** the detail of an indoor strength session without a distance channel is shown
- **THEN** the axis toggle is not offered and the charts use moving time

### Requirement: Charts synchronized with the map
Hovering or touching a point in any chart of the detail screen SHALL show the values at that point in every chart and mark the position recorded at that point on the map.

#### Scenario: Hover synchronizes charts and map
- **WHEN** the user hovers over a point in the combined chart of an activity with GPS
- **THEN** every per-metric chart shows its value at that point and the map marks the position recorded there

### Requirement: Zones API
The activity detail API SHALL return the activity's time in heart-rate zones, power zones and pace zones as the source reports them, each zone with its number, its bounds and its time in seconds. A zone kind the source does not report SHALL be absent.

#### Scenario: Heart-rate zones of a run
- **WHEN** a client requests a run whose source reports heart-rate zone bounds and times
- **THEN** the response holds each heart-rate zone with its bounds in bpm and its seconds

#### Scenario: No power zones without power
- **WHEN** a client requests a run without power
- **THEN** the response holds no power zones

### Requirement: Zones on the detail screen
The detail screen SHALL show each zone kind the activity has as a card under its own heading, in the same card style and with the same heading style as the laps and the per-metric charts, as horizontal bars, one per zone the source reports, with the zone's bounds, its time and its share of the total.

#### Scenario: Heart-rate zones shown
- **WHEN** the detail of a run with 20 min in zone 2 out of 50 min total is shown
- **THEN** the heart-rate zone bars show zone 2 with 20:00 and 40 %

#### Scenario: Activity without zones
- **WHEN** the detail of an activity without any zone times is shown
- **THEN** no zone section is shown

### Requirement: Laps API
The activity detail API SHALL return the laps recorded in the activity's original FIT file, in order, each with its number, start offset, elapsed and moving time, distance, average speed, average and maximum heart rate, average power, average cadence and elevation gain where recorded. An activity without a FIT file SHALL have no laps.

#### Scenario: Run with three laps
- **WHEN** a client requests a run whose FIT file holds three laps
- **THEN** the response holds three laps in recorded order with their distance, times and averages

#### Scenario: No FIT file
- **WHEN** a client requests an activity whose original file is a GPX file or missing
- **THEN** the response holds no laps

### Requirement: Laps table on the detail screen
The detail screen SHALL show the laps of an activity with more than one lap as a table under a "Laps" heading, set apart from the zones: number, duration, distance, pace for run-family sports or speed otherwise, average heart rate, and average power when any lap has power.

#### Scenario: Laps shown
- **WHEN** the detail of a run with five laps is shown
- **THEN** a table lists the five laps with duration, distance, pace and average heart rate

#### Scenario: Single lap hidden
- **WHEN** the detail of an activity with one lap is shown
- **THEN** no laps table is shown

#### Scenario: Lap row highlight
- **WHEN** the user hovers a lap in the laps table
- **THEN** the whole row of that lap is highlighted

#### Scenario: Zones and laps apart
- **WHEN** the detail of a run with heart-rate zones and five laps is shown
- **THEN** the zone bars (with each percentage right after its bar) are under a "Heart rate zones" heading and the laps table, in its own bordered block, under a separate "Laps" heading

### Requirement: Per-metric charts
Below zones and laps, the detail screen SHALL show one small chart for each of cadence and grade-adjusted pace (run-family sports only), and for run-family sports also ground contact time, ground contact balance, vertical oscillation, vertical ratio and stride length, that the recording contains. Each chart SHALL be headed by its name and its average over the activity, or its value at the cursor while hovering.

#### Scenario: Run with running dynamics
- **WHEN** the detail of a run recorded with running dynamics is shown
- **THEN** small charts for cadence, GAP, ground contact time, ground contact balance, vertical oscillation, vertical ratio and stride length are shown, each with its average

#### Scenario: Ride shows cadence only
- **WHEN** the detail of a ride whose recording has cadence and step length channels is shown
- **THEN** only the cadence chart is shown among the per-metric charts

#### Scenario: Nothing to show
- **WHEN** the detail of an activity with none of these channels is shown
- **THEN** no per-metric chart section is shown

### Requirement: Per-metric chart style
Grade-adjusted pace SHALL be drawn as a line in the pace color. The other per-metric charts SHALL be drawn as dots: cadence in orange, stride length in its own color, and the running dynamics in the colors of their quality bands. Each chart SHALL be wide enough for its heading on one line, in one column on narrow screens and at most three columns, and set apart from its neighbors.

#### Scenario: Dots and lines
- **WHEN** the detail of a run with running dynamics is shown
- **THEN** GAP is drawn as a line in the pace color, and cadence, stride length and the running dynamics as dots, cadence in orange

#### Scenario: Heading stays on one line
- **WHEN** the user hovers a ground contact time chart on a 360 px wide viewport and the value at the cursor changes from 244 ms to 1012 ms
- **THEN** the chart heading stays on one line and the page does not move

### Requirement: Running dynamics quality bands
Each sample of ground contact time, vertical oscillation and vertical ratio SHALL be colored by its Garmin Connect band: purple (excellent), blue (good), green (average), orange (fair) or red (poor). Ground contact time SHALL be purple below 218 ms, blue below 249, green below 278, orange up to 308 and red above.

#### Scenario: Ground contact time bands
- **WHEN** a run has ground contact time samples of 210, 230, 260, 300 and 320 ms
- **THEN** they are colored purple, blue, green, orange and red

### Requirement: Vertical oscillation and ratio bands
Vertical oscillation SHALL be purple below 6.4 cm, blue below 8.2, green below 9.8, orange up to 11.5 and red above. Vertical ratio SHALL be purple below 6.1 %, blue below 7.5, green below 8.7, orange up to 10.1 and red above.

#### Scenario: Band limits
- **WHEN** a run has vertical oscillation samples of 6.4, 8.2, 9.7, 9.8 and 11.5 cm
- **THEN** they are colored blue, green, green, orange and orange

#### Scenario: Vertical ratio bands
- **WHEN** a run has vertical ratio samples of 6.0, 7.4, 8.6, 10.1 and 10.2 %
- **THEN** they are colored purple, blue, green, orange and red

### Requirement: Ground contact balance bands
Each ground contact balance sample (% left) SHALL be green from 49.3 to 50.7, orange from 47.9 to 52.2 outside the green band, and red outside 47.9 to 52.2.

#### Scenario: Balance bands
- **WHEN** a run has ground contact balance samples of 50.0, 48.5 and 53.0 % left
- **THEN** they are colored green, orange and red

### Requirement: Charts need the recording
The combined chart and the per-metric charts SHALL be shown only when the activity's streams are available. Otherwise the detail screen SHALL say that the recording is not downloaded yet, or that the activity has no recording, and still show zones and laps when it has them.

#### Scenario: Details not downloaded yet
- **WHEN** the detail of an activity whose details are still pending is shown
- **THEN** the summary is displayed with a note that the recording is not downloaded yet, and no map or charts
