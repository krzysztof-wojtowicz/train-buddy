# Spec Delta

## ADDED Requirements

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

### Requirement: Health cards without empty strips
On a phone, legend, headline and chart of a Health card SHALL follow each other without an empty line reserved for values that are not shown.

#### Scenario: Legend on a phone
- **WHEN** Health is shown on a 402 px viewport and no day is picked
- **THEN** there is no blank row between the legend and the chart, and picking a day moves nothing

## MODIFIED Requirements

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
