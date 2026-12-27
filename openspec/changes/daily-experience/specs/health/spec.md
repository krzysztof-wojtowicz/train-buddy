# Spec Delta

## ADDED Requirements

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

### Requirement: Performance card
Health SHALL show a Performance card below the metric cards with the running and cycling VO2 max and the race times, labelled as estimates from the threshold pace. Missing values SHALL be left out, and without any value the card SHALL NOT be shown.

#### Scenario: VO2 max and races
- **WHEN** running VO2 max is 51 and a threshold pace is known
- **THEN** the card shows 51 with its date and four race times labelled "Estimate"

#### Scenario: Nothing known
- **WHEN** there is neither a VO2 max nor a threshold pace
- **THEN** no Performance card is shown

## MODIFIED Requirements

### Requirement: Health screen range
The Health screen SHALL load for a page-wide range chosen in the header: 7 days (default), 90 days, 1 year, or a custom range from a date range picker, ending today for the presets.

#### Scenario: Default range
- **WHEN** Health is opened on 2026-12-23
- **THEN** the charts cover 2026-12-17 to 2026-12-23

#### Scenario: Pick 90 days
- **WHEN** the user picks 90 days
- **THEN** the charts reload for 2026-09-25 to 2026-12-23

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
