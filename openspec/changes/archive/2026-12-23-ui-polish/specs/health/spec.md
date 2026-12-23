## ADDED Requirements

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
The HRV and Resting HR cards SHALL each chart their metric over the range in the heart-rate color: one value per day as a line, its 7-day average line, and the baseline as a band (60-day mean ± one SD). Days without a value SHALL leave a gap; without a baseline no band is drawn.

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
The Sleep card SHALL chart, per day, two bars side by side: sleep duration in hours in the sleep color (purple) and sleep score colored by the sleep score color rule, each on its own scale, plus the 7-day average sleep duration as a gray line. A day without a value SHALL have no bar.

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
After the first load, changing the Health range SHALL keep every card showing its current content until the new data arrives, then animate the charts to the new dates in under 400 ms, as the Dashboard's animated range change does. Under reduced motion the update SHALL be immediate.

#### Scenario: No flash on range change
- **WHEN** Health shows 30 days and the user picks 1 year
- **THEN** the cards keep their 30-day content, without placeholders, until the 1-year data arrives

#### Scenario: Charts zoom out
- **WHEN** the 1-year data has arrived after a switch from 30 days
- **THEN** each chart animates out to the last year

#### Scenario: Reduced motion on Health
- **WHEN** the user prefers reduced motion and picks another range
- **THEN** the charts show the new range without animation

## MODIFIED Requirements

### Requirement: Health screen range
The Health screen SHALL load for a page-wide range chosen in the header: 30 days (default), 90 days, 1 year, or a custom range from a date range picker, ending today for the presets.

#### Scenario: Default range
- **WHEN** Health is opened on 2026-12-23
- **THEN** the charts cover 2026-11-24 to 2026-12-23

#### Scenario: Pick 90 days
- **WHEN** the user picks 90 days
- **THEN** the charts reload for 2026-09-25 to 2026-12-23

### Requirement: Health layout
The metric cards SHALL be stacked in one column below 1024 px. From 1024 px they SHALL sit in two columns: HRV and Resting HR side by side, Sleep across the full width, then Steps and Floors side by side.

#### Scenario: Phone layout
- **WHEN** Health is opened on a 390 px viewport
- **THEN** the five cards are stacked in one column, without horizontal scrolling

#### Scenario: Desktop layout
- **WHEN** Health is opened on a 1280 px viewport
- **THEN** HRV and Resting HR share the first row, Sleep fills the second, and Steps and Floors share the third

### Requirement: Health loading and empty states
Each metric card SHALL show skeleton placeholders for its headline and chart until the data first arrives. A range without any wellness day SHALL show "No health data in this range" in each chart area.

#### Scenario: Loading
- **WHEN** Health is opened and the requests have not resolved
- **THEN** each card shows placeholders in the shape of its headline and chart

#### Scenario: Empty range
- **WHEN** the chosen range has no wellness days
- **THEN** each card's chart area shows "No health data in this range"

## REMOVED Requirements

### Requirement: Metric tiles
**Reason**: The tiles become the headlines of the per-metric cards.
**Migration**: See "Metric cards"; the headline values and colors are unchanged.

### Requirement: Metric chart
**Reason**: A single selectable chart is replaced by one chart per metric.
**Migration**: See "Heart chart cards", "Sleep chart card" and "Steps and floors chart cards".
