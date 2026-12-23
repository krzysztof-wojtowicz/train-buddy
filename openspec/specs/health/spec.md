# health Specification

## Purpose

Health metrics over time (HRV, resting heart rate, sleep, steps and floors), shown calmly and readably next to training, from the daily wellness data.

## Requirements

### Requirement: Wellness series API
`GET /wellness/series?from&to` SHALL return one entry per stored wellness day in the range, oldest first, with HRV, resting HR, sleep seconds, sleep score, sleep quality, steps and floors climbed, each none when not reported. A range over 366 days or ending before it starts SHALL be rejected with 422.

#### Scenario: Day with all values
- **WHEN** the wellness of 2026-12-20 reports HRV 54, resting HR 48, 7 h 10 min sleep with score 82 and quality 2, 9812 steps and 12 floors
- **THEN** its entry holds hrv 54, resting_hr 48, sleep_s 25800, sleep_score 82, sleep_quality 2, steps 9812 and floors 12

#### Scenario: Value not reported
- **WHEN** a day's wellness has no floors climbed
- **THEN** its entry holds floors none

#### Scenario: Range too long
- **WHEN** the range spans 400 days
- **THEN** the response is 422 with a detail message

### Requirement: Health screen range
The Health screen SHALL load for a page-wide range chosen in the header: 30 days (default), 90 days, 1 year, or a custom range from a date range picker, ending today for the presets.

#### Scenario: Default range
- **WHEN** Health is opened on 2026-12-23
- **THEN** the chart covers 2026-11-24 to 2026-12-23

#### Scenario: Pick 90 days
- **WHEN** the user picks 90 days
- **THEN** the chart reloads for 2026-09-25 to 2026-12-23

### Requirement: Metric tiles
A row of tiles SHALL show HRV (7-day average in ms with its HRV status), Resting HR (7-day average in bpm with the difference "vs normal"), Sleep (last night's duration with score and quality), Steps and Floors (latest day with the 7-day average). Colors SHALL follow the Recovery card rules. A tile without data SHALL show a dash.

#### Scenario: Tiles shown
- **WHEN** HRV 7-day average is 52 within normal, resting HR 51.6 against 49.4, sleep 6 h 35 min with score 77 and quality 2, and yesterday had 9812 steps with a 7-day average of 8450
- **THEN** the tiles show "52 ms" Balanced, "52 bpm" "+2 vs normal", "6 h 35 min" with 77 in the warning color and "Good", and "9 812" with "avg 8 450"

#### Scenario: Sleep quality labels
- **WHEN** sleep quality is 1, 2, 3 or 4
- **THEN** the Sleep tile shows "Great", "Good", "Average" or "Poor"

#### Scenario: Metric without data
- **WHEN** no day in the last 7 has floors
- **THEN** the Floors tile shows a dash

### Requirement: Metric chart
Selecting a tile SHALL mark it selected and show its metric in a large chart over the range: one point per day, a 7-day average line, and for HRV the normal band (60-day mean ± one SD). HRV SHALL be selected on opening. Days without a value SHALL leave a gap.

#### Scenario: Select sleep
- **WHEN** the user selects the Sleep tile
- **THEN** the tile is marked selected and the chart shows sleep hours per day with the 7-day average

#### Scenario: HRV band
- **WHEN** Health opens with an HRV baseline of 52 and SD 6
- **THEN** the HRV chart shows a band from 46 to 58 ms

#### Scenario: Missing days
- **WHEN** three days in the range have no HRV
- **THEN** the HRV chart has a gap at those days

#### Scenario: Hover a day
- **WHEN** the user hovers 2026-12-20 on the chart
- **THEN** the chart shows that day's date and value

### Requirement: Health layout
The tiles SHALL sit in one row on a viewport at least 1024 px wide, two per row below 768 px, with the chart under them across the full width.

#### Scenario: Phone layout
- **WHEN** Health is opened on a 390 px viewport
- **THEN** the tiles are two per row and the chart is below, without horizontal scrolling

### Requirement: Health loading and empty states
The tiles and the chart SHALL show skeleton placeholders until their data arrives. A range without any wellness day SHALL show "No health data in this range" in the chart card.

#### Scenario: Loading
- **WHEN** Health is opened and the requests have not resolved
- **THEN** each tile and the chart show placeholders in their shape

#### Scenario: Empty range
- **WHEN** the chosen range has no wellness days
- **THEN** the chart card shows "No health data in this range"
