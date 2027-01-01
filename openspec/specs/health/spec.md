# health Specification

## Purpose

Health metrics over time (HRV, resting heart rate, sleep, steps and floors) from the daily wellness data, with VO2 max and race time estimates.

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
The Health screen SHALL load for a page-wide range chosen in the header: 7 days (default), 90 days, 1 year, or a custom range from a date range picker, ending today for the presets.

#### Scenario: Default range
- **WHEN** Health is opened on 2026-12-23
- **THEN** the charts cover 2026-12-17 to 2026-12-23

#### Scenario: Pick 90 days
- **WHEN** the user picks 90 days
- **THEN** the charts reload for 2026-09-25 to 2026-12-23

### Requirement: Health layout
The cards SHALL be stacked in one column below 1024 px. From 1024 px they SHALL sit in two columns: HRV and Resting HR side by side, Sleep across the full width, Check-in across the full width, then Steps and Floors side by side.

#### Scenario: Phone layout
- **WHEN** Health is opened on a 390 px viewport
- **THEN** the six cards are stacked in one column, without horizontal scrolling

#### Scenario: Desktop layout
- **WHEN** Health is opened on a 1280 px viewport
- **THEN** HRV and Resting HR share the first row, Sleep fills the second, Check-in the third, and Steps and Floors share the fourth

### Requirement: Health loading and empty states
Each metric card SHALL show skeleton placeholders for its headline and chart until the data first arrives. A range without any wellness day SHALL show "No health data in this range" in each chart area.

#### Scenario: Loading
- **WHEN** Health is opened and the requests have not resolved
- **THEN** each card shows placeholders in the shape of its headline and chart

#### Scenario: Empty range
- **WHEN** the chosen range has no wellness days
- **THEN** each card's chart area shows "No health data in this range"

### Requirement: Metric cards
Health SHALL show one card per metric, in the order HRV, Resting HR, Sleep, Steps, Floors. Each card SHALL show its headline value: HRV 7-day average in ms with its HRV status, Resting HR 7-day average in bpm with the difference "vs normal", Sleep last night's duration with score and quality, Steps and Floors the latest day with the 7-day average. Colors SHALL follow the Recovery card rules; a missing headline SHALL show a dash.

#### Scenario: Headlines shown
- **WHEN** HRV 7-day average is 52 within normal, resting HR 51.6 against 49.4, sleep 6 h 35 min with score 77 and quality 2, and yesterday had 9812 steps with a 7-day average of 8450
- **THEN** the cards show "52 ms" Balanced, "52 bpm" "+2 vs normal", "6 h 35 min" with 77 in the warning color and "Good", and "9 812" with "avg 8 450"

#### Scenario: Sleep quality labels
- **WHEN** sleep quality is 1, 2, 3 or 4
- **THEN** the Sleep card shows "Great", "Good", "Average" or "Poor"

#### Scenario: Metric without data
- **WHEN** no day in the last 7 has floors
- **THEN** the Floors card headline shows a dash

### Requirement: Heart chart cards
The HRV and Resting HR cards SHALL each chart their metric over the range in the heart-rate color: one value per day as a line, its 7-day average line, and the normal range as a band (60-day mean ± one SD, for HRV the range of dashboard / HRV status). Days without a value SHALL leave a gap; without a range no band is drawn.

#### Scenario: HRV band
- **WHEN** Health opens with an HRV baseline of 52 and SD 6
- **THEN** the HRV chart shows a band from 46 to 58 ms, its daily line in the heart-rate color and the 7-day average line

#### Scenario: Resting HR band
- **WHEN** the resting HR baseline is 49 with SD 2
- **THEN** the Resting HR chart shows a band from 47 to 51 bpm and its daily line in the heart-rate color

#### Scenario: Missing days
- **WHEN** three days in the range have no HRV
- **THEN** the HRV chart has a gap at those days

#### Scenario: Hover a day
- **WHEN** the user hovers 2026-12-20 on the HRV chart
- **THEN** the chart shows that day's date and value

### Requirement: Sleep chart card
The Sleep card SHALL chart, per day, two bars side by side: sleep duration in hours in the sleep color (purple) and sleep score colored by the rule of dashboard / Recovery colors, each on its own scale, plus the 7-day average sleep duration as a gray line. A day without a value SHALL have no bar.

#### Scenario: Two bars per day
- **WHEN** 2026-12-20 has 7 h 10 min of sleep with score 82
- **THEN** that day shows a purple duration bar and next to it a score bar in the success color

#### Scenario: Score bar colors
- **WHEN** three days have scores 85, 72 and 55
- **THEN** their score bars are in the success, warning and danger color respectively

#### Scenario: Average sleep line
- **WHEN** the Sleep chart is shown
- **THEN** a gray line shows the 7-day average sleep duration

#### Scenario: Hover a night
- **WHEN** the user hovers 2026-12-20 on the Sleep chart
- **THEN** the chart shows that day's date, duration and score

### Requirement: Steps and floors chart cards
The Steps card SHALL chart daily steps as blue bars and the Floors card daily floors as green bars, each with its 7-day average as a gray line. A day without a value SHALL have no bar.

#### Scenario: Steps bars
- **WHEN** the Steps chart is shown for 30 days
- **THEN** it has one blue bar per day with steps and a gray 7-day average line

#### Scenario: Floors bars
- **WHEN** the Floors chart is shown
- **THEN** it has one green bar per day with floors and a gray 7-day average line

### Requirement: Smooth range change on Health
After the first load, changing the Health range SHALL keep every card showing its current content until the new data arrives, then animate every chart (HRV, Resting HR, Sleep, Steps, Floors) and headline value to the new data in under 400 ms, as "Data changes animate in place" describes, with x and y axes moving together and no jump when the animation ends. Under reduced motion the update SHALL be immediate.

#### Scenario: No flash on range change
- **WHEN** Health shows 90 days and the user picks 1 year
- **THEN** the cards keep their 90-day content, without placeholders, until the 1-year data arrives

#### Scenario: Charts zoom out
- **WHEN** the 1-year data has arrived after a switch from 90 days
- **THEN** each chart animates out to the last year

#### Scenario: Bar charts animate
- **WHEN** the 1-year data has arrived after a switch from 90 days
- **THEN** the Sleep, Steps and Floors charts animate their x and y scales together and do not change scale again after the animation

#### Scenario: Reduced motion on Health
- **WHEN** the user prefers reduced motion and picks another range
- **THEN** the charts show the new range without animation

### Requirement: Performance API
`GET /performance?today` SHALL return the newest running and cycling VO2 max of the last 90 days with date and source, Garmin before intervals.icu, and race time estimates for 5 km, 10 km, half marathon and marathon computed from the run threshold pace. Unknown values SHALL be none.

#### Scenario: Garmin first
- **WHEN** Garmin and intervals.icu both report a running VO2 max
- **THEN** the Garmin value is returned with source Garmin

#### Scenario: Only intervals.icu
- **WHEN** only the wellness data has a VO2 max
- **THEN** it is returned as the running value with source intervals.icu

#### Scenario: Estimates
- **WHEN** the run threshold pace is 4:00 per km
- **THEN** the 10 km estimate is between 38 and 40 minutes and the marathon estimate is slower per km than the half marathon

#### Scenario: No threshold
- **WHEN** no run threshold pace is known
- **THEN** there are no estimates

#### Scenario: Earlier VO2 max
- **WHEN** the running VO2 max is 57.4 today and was 56.8 at the newest reading of the same source at least 14 days before today
- **THEN** the answer also holds the 56.8 with its date

#### Scenario: Earlier estimates
- **WHEN** the newest run at least 14 days old carried a threshold pace of 4:05 per km and today's is 4:00
- **THEN** each estimate also holds the time computed from 4:05

#### Scenario: Nothing earlier
- **WHEN** there is no reading and no run with a threshold pace from 14 to 103 days before today
- **THEN** the earlier values are none

#### Scenario: Rating
- **WHEN** the athlete is a man of 34 and the VO2 max is 52
- **THEN** the answer holds the rating "Excellent" and the limits 40.5, 44, 48.3 and 54

#### Scenario: No profile
- **WHEN** the birth date or the sex is not set
- **THEN** the rating and its limits are none

### Requirement: Performance card
Health SHALL show a Performance card below the metric cards with the running and cycling VO2 max as gauges and the race times, labelled as estimates from the threshold pace, each with its change over 14 days. Missing values SHALL be left out, and without any value the card SHALL NOT be shown. In a wide card the gauges and the race times SHALL be side by side.

#### Scenario: VO2 max and races
- **WHEN** running VO2 max is 51 and a threshold pace is known
- **THEN** the card shows 51 with its date and four race times labelled "Estimate"

#### Scenario: One row on a desktop
- **WHEN** the card is shown on a 1512 px viewport
- **THEN** both gauges and the four race times are in one row

#### Scenario: Nothing known
- **WHEN** there is neither a VO2 max nor a threshold pace
- **THEN** no Performance card is shown

### Requirement: VO2 max gauge
Each VO2 max SHALL be a gauge of five arcs colored red, orange, green, blue and purple for Poor, Fair, Good, Excellent and Superior, with a pointer at the value, and the value and its rating as text. Without a rating the value SHALL be shown without arcs, with a link to the athlete profile in Settings.

#### Scenario: Pointer
- **WHEN** the VO2 max is 52 with the limits 40.5, 44, 48.3 and 54
- **THEN** the pointer is in the blue arc, past its middle, with "52" and "Excellent" as text

#### Scenario: Value beyond the scale
- **WHEN** the VO2 max is 75
- **THEN** the pointer is at the end of the purple arc

#### Scenario: No athlete profile
- **WHEN** no birth date is set
- **THEN** the card shows 52 without arcs and a link to Settings

### Requirement: VO2 max rating
A VO2 max SHALL be rated by age on the shown day and sex with Garmin's published limits: Poor below the first limit, then Fair, Good, Excellent and Superior from each limit on. Below 20 years the limits of 20-29 SHALL apply, above 79 those of 70-79. Running and cycling SHALL use the same limits.

#### Scenario: On the limit
- **WHEN** a woman of 45 has a VO2 max of 39.7
- **THEN** it is rated Excellent

#### Scenario: Birthday
- **WHEN** a man turns 40 today and has a VO2 max of 52.6
- **THEN** it is rated Superior, by the limits of 40-49

### Requirement: Performance trends
Next to each VO2 max and race time the card SHALL show an arrow with the change over 14 days in words or numbers: up for a higher VO2 max or a faster time, down for the opposite, a flat mark for none. Improvement SHALL have the success color, decline the warning color. Without an earlier value nothing SHALL be shown.

#### Scenario: VO2 max rising
- **WHEN** VO2 max is 57.4 and was 56.8
- **THEN** an up arrow in the success color with "+0.6" is shown

#### Scenario: Slower estimate
- **WHEN** the 10 km estimate is 40:10 and was 39:50
- **THEN** a down arrow in the warning color with "20 s slower" is shown

#### Scenario: Unchanged
- **WHEN** the VO2 max is the same as 14 days ago
- **THEN** a flat mark with "No change" is shown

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
Health SHALL show a "VO2 max history" card below the Performance card with one chart of the running and cycling VO2 max, each a line in its sport's color. A sport without a reading in the chosen range SHALL have no line and no legend entry. At every position of the cursor the legend SHALL show a value for each line: the last reading up to that day, before the first one the first. Without any stored reading the card SHALL NOT be shown.

#### Scenario: Two sports
- **WHEN** there are running and cycling readings
- **THEN** one chart shows a line for each in its sport's color, with a legend

#### Scenario: Only running
- **WHEN** there are no cycling readings
- **THEN** the chart and its legend show running only

#### Scenario: Pick a reading
- **WHEN** the user hovers a day with a running reading of 57.4 and no cycling reading
- **THEN** the legend shows the date, 57.4 for running and the last cycling reading before it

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

### Requirement: Health cards without empty strips
On a phone, legend, headline and chart of a Health card SHALL follow each other without an empty line reserved for values that are not shown.

#### Scenario: Legend on a phone
- **WHEN** Health is shown on a 402 px viewport and no day is picked
- **THEN** there is no blank row between the legend and the chart, and picking a day moves nothing

### Requirement: Check-in card
Health SHALL show a Check-in card that charts energy, soreness, stress and mood over the page's range in one chart, each as a line of its own color on a scale from 1 to 5, with a legend. Days without an answer SHALL leave a gap. Over 31 days the lines SHALL be 7-day averages, and the card SHALL say so. Below the chart it SHALL say on how many of the answered days alcohol was drunk, and on how many a lot. The card SHALL load, fail and change its range like the metric cards.

#### Scenario: Four lines
- **WHEN** Health shows 7 days with check-ins
- **THEN** one chart shows four lines in different colors

#### Scenario: Equal answers
- **WHEN** energy and mood are both 4 on every day
- **THEN** both lines can be seen, and picking a day shows 4 for both

#### Scenario: Long range
- **WHEN** the user picks 1 year
- **THEN** the lines are 7-day averages and labelled as such

#### Scenario: Missing day
- **WHEN** one day of the week has no check-in
- **THEN** the lines have a gap there

#### Scenario: Alcohol
- **WHEN** four check-ins of the range answer none, some, a lot and some
- **THEN** the card says "Alcohol on 3 of 4 days, a lot on 1"

#### Scenario: No check-ins
- **WHEN** the range has no check-in
- **THEN** the card says "No check-ins in this range"

### Requirement: Check-in note of a day
Below the check-in chart the card SHALL show the note of the day under the cursor, and nothing without a cursor or a note. The line SHALL keep its place, so that the page does not move.

#### Scenario: Day with a note
- **WHEN** the user points at a day with the note "Heavy legs"
- **THEN** the card shows "Heavy legs" and no other note

#### Scenario: Day without a note
- **WHEN** the user moves on to a day without a note, or away from the chart
- **THEN** no note is shown
