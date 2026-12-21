# Spec Delta

## Purpose

Shows the detailed analysis of one recorded activity below its summary: a combined stream chart, time in zones, laps and per-metric charts for cadence, GAP and running dynamics, plus the APIs that serve zones and laps.

## ADDED Requirements

### Requirement: Combined stream chart
The detail screen SHALL show one chart that overlays heart rate (red), speed or pace (blue), power and elevation (green), each on its own value scale. Pace (min/km, faster at the top) SHALL replace speed (km/h) for run-family sports. A metric whose channel the recording lacks SHALL not be offered.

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
Each offered metric of the combined chart SHALL have a toggle in its color. Heart rate and speed or pace SHALL be shown by default; power and elevation SHALL be hidden by default. Toggling a metric SHALL show or hide it without a page reload.

#### Scenario: Default metrics
- **WHEN** the detail of a ride with heart rate, speed, power and altitude is opened
- **THEN** heart rate and speed are drawn and power and elevation are not

#### Scenario: Turn a metric on
- **WHEN** the user switches on the elevation toggle
- **THEN** elevation is drawn in the chart without a page reload

#### Scenario: Turn a metric off
- **WHEN** the user switches off the heart rate toggle
- **THEN** heart rate is no longer drawn and the other shown metrics stay

### Requirement: Readable value axes
The combined chart SHALL label at most two value axes: the first shown metric on the left and the second on the right, each axis's labels in its metric's color. Further shown metrics SHALL have no axis labels; their values SHALL appear under the cursor.

#### Scenario: Two metrics shown
- **WHEN** heart rate and pace are shown
- **THEN** the left axis is labeled in bpm in red and the right axis in min/km in blue

#### Scenario: Four metrics shown
- **WHEN** heart rate, speed, power and elevation are all shown
- **THEN** only two value axes are labeled, and hovering a point shows all four values at that point

### Requirement: Time or distance axis
The combined chart and the per-metric charts SHALL share an x axis that the user switches between moving time (pauses longer than 10 s cut out) and distance, with a segmented toggle whose marker slides to the chosen option. Without a distance channel only time SHALL be offered.

#### Scenario: Switch to distance
- **WHEN** the user picks Distance on the axis toggle
- **THEN** the combined chart and every per-metric chart plot their values against distance in km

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
The detail screen SHALL show each zone kind the activity has as horizontal bars, one per zone, with the zone's bounds, its time and its share of the total.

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
The detail screen SHALL show the laps of an activity with more than one lap as a table: number, duration, distance, pace for run-family sports or speed otherwise, average heart rate, and average power when any lap has power.

#### Scenario: Laps shown
- **WHEN** the detail of a run with five laps is shown
- **THEN** a table lists the five laps with duration, distance, pace and average heart rate

#### Scenario: Single lap hidden
- **WHEN** the detail of an activity with one lap is shown
- **THEN** no laps table is shown

### Requirement: Per-metric charts
Below zones and laps, the detail screen SHALL show one small chart for each of cadence, grade-adjusted pace (run-family sports only), ground contact time, ground contact balance, vertical oscillation, vertical ratio and step length that the recording contains, each headed by its name and its average over the activity.

#### Scenario: Run with running dynamics
- **WHEN** the detail of a run recorded with running dynamics is shown
- **THEN** small charts for cadence, GAP, ground contact time, ground contact balance, vertical oscillation, vertical ratio and step length are shown, each with its average

#### Scenario: Ride shows cadence only
- **WHEN** the detail of a ride with cadence but no running dynamics is shown
- **THEN** only the cadence chart is shown among the per-metric charts

#### Scenario: Nothing to show
- **WHEN** the detail of an activity with none of these channels is shown
- **THEN** no per-metric chart section is shown

### Requirement: Charts need the recording
The combined chart and the per-metric charts SHALL be shown only when the activity's streams are available. Otherwise the detail screen SHALL say that the recording is not downloaded yet, or that the activity has no recording, and still show zones and laps when it has them.

#### Scenario: Details not downloaded yet
- **WHEN** the detail of an activity whose details are still pending is shown
- **THEN** the summary is displayed with a note that the recording is not downloaded yet, and no map or charts
