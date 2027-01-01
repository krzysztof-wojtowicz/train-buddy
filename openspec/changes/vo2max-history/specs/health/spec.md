# Spec Delta

## ADDED Requirements

### Requirement: VO2 max history API
`GET /performance/vo2max` SHALL return all stored running and cycling VO2 max readings, each with its date, oldest first. For running a day's Garmin reading SHALL come before that of intervals.icu; cycling has Garmin readings only. A zero or absent value SHALL NOT be a reading.

#### Scenario: All years
- **WHEN** running readings are stored for 2019-10-04, 2023-05-10 and 2026-12-16
- **THEN** the answer holds the three with their dates, oldest first

#### Scenario: Both sources on a day
- **WHEN** a day has 57.4 from Garmin and 57 from intervals.icu
- **THEN** its running reading is 57.4

#### Scenario: Only intervals.icu on a day
- **WHEN** a day has a VO2 max from intervals.icu and none from Garmin
- **THEN** that value is its running reading

#### Scenario: Zero in history
- **WHEN** the source reports a VO2 max of 0 for a day
- **THEN** the day has no reading

#### Scenario: No readings
- **WHEN** no VO2 max is stored
- **THEN** both lists are empty

### Requirement: VO2 max history card
Health SHALL show a "VO2 max history" card below the Performance card with one chart of the running and cycling VO2 max, each a line in its sport's color. A sport without a reading in the chosen range SHALL have no line and no legend entry. Without any stored reading the card SHALL NOT be shown.

#### Scenario: Two sports
- **WHEN** there are running and cycling readings
- **THEN** one chart shows a line for each in its sport's color, with a legend

#### Scenario: Only running
- **WHEN** there are no cycling readings
- **THEN** the chart and its legend show running only

#### Scenario: Pick a reading
- **WHEN** the user hovers a day with a running reading of 57.4 and no cycling reading
- **THEN** the legend shows the date, 57.4 for running and a dash for cycling

#### Scenario: No history
- **WHEN** no VO2 max is stored
- **THEN** the card is not shown

#### Scenario: History cannot be loaded
- **WHEN** the request fails
- **THEN** an error message is shown in place of the card and the rest of Health stays usable

### Requirement: VO2 max history range
The card SHALL have its own range, "Last month" (the last 30 days), "1 year" (the last 365 days) or "All", each ending today, with "All" chosen at first. It SHALL NOT follow the page range. Changing it SHALL animate the chart as "Data changes animate in place" describes. A range without a reading SHALL show "No VO2 max in this range".

#### Scenario: All at first
- **WHEN** Health is opened with readings since 2019-10-04
- **THEN** the chart starts at 2019-10-04

#### Scenario: Last month
- **WHEN** the user picks "Last month" on 2026-12-31
- **THEN** the chart shows only readings since 2026-12-02

#### Scenario: One year
- **WHEN** the user picks "1 year" on 2026-12-31
- **THEN** the chart shows only readings since 2026-01-01

#### Scenario: Page range changed
- **WHEN** the user picks 90 days for the page
- **THEN** the VO2 max history chart stays as it was

#### Scenario: Range without a reading
- **WHEN** the newest reading is 45 days old and the user picks "Last month"
- **THEN** the card says "No VO2 max in this range", and the other ranges can still be picked

#### Scenario: Years on a phone
- **WHEN** seven years are shown on a 390 px viewport
- **THEN** the time axis has year labels that do not overlap

### Requirement: Gaps in VO2 max history
Readings of a sport at most 90 days apart SHALL be joined by its line. A longer break SHALL leave a gap, and a reading with such a break or the end of the shown readings on both sides SHALL be shown as a dot.

#### Scenario: Days without a reading
- **WHEN** two running readings are 69 days apart with none between
- **THEN** the line joins them

#### Scenario: Long break
- **WHEN** two cycling readings are 340 days apart
- **THEN** the line has a gap between them, also when there are running readings in that time

#### Scenario: Single reading
- **WHEN** a sport has one reading in the range
- **THEN** it is shown as a dot
