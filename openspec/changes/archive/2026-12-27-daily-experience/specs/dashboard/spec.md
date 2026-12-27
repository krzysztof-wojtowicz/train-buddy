# Spec Delta

## ADDED Requirements

### Requirement: Calendar keeps its size while loading
Changing the month SHALL NOT change the height of the calendar card or of any week row, whatever the number of entries. The former content SHALL stay until the new month arrives, without placeholders.

#### Scenario: Next month
- **WHEN** the user presses next
- **THEN** every week row keeps its height before, during and after loading

#### Scenario: Busy day
- **WHEN** a day has five entries
- **THEN** its row is as high as a row without entries

### Requirement: Readiness on the Recovery card
The Recovery card SHALL show the readiness score as its main figure with its level, marked "Provisional" when it is. Without a score it SHALL show a dash.

#### Scenario: Score shown
- **WHEN** readiness is 79
- **THEN** the card shows 79 and "Ready"

#### Scenario: Provisional
- **WHEN** readiness is 68 without an HRV range
- **THEN** the card shows 68, "Moderate" and "Provisional"

#### Scenario: Readiness unavailable
- **WHEN** the readiness request fails
- **THEN** the card still shows HRV, resting HR and sleep

### Requirement: Equal column heights
From 1024 px the form widget and the calendar SHALL have one height, and the Goals card SHALL end with the left column and scroll inside, without a visible scrollbar. Below 1024 px the Goals card SHALL have its full height.

#### Scenario: One height in the first row
- **WHEN** the Dashboard is opened 1280 px wide
- **THEN** the form widget and the calendar start and end at the same height

#### Scenario: Many goals
- **WHEN** the Dashboard is opened 1280 px wide with twelve goals
- **THEN** the Goals card ends where the left column ends, its list scrolls and no scrollbar takes width

#### Scenario: Many goals on a phone
- **WHEN** the Dashboard is opened 390 px wide with twelve goals
- **THEN** all goals are shown without an inner scroll

### Requirement: Open Today from the Dashboard
The Dashboard header SHALL have a "Today" button that opens the Today screen, marked while today has no check-in.

#### Scenario: Check-in open
- **WHEN** today has no check-in
- **THEN** the button is marked and its accessible name says the check-in is open

#### Scenario: Check-in done
- **WHEN** today has a check-in
- **THEN** the button is not marked

## MODIFIED Requirements

### Requirement: Recovery card
The Dashboard SHALL show a Recovery card from the recovery summary with three metrics of one layout: HRV in ms, resting HR in bpm and sleep duration. Each SHALL show the newest value as its figure and the 7-day average below it, and its state: the HRV status, the whole-number resting HR difference to the 60-day mean labelled "vs normal", and the sleep score. Missing values SHALL show a dash.

#### Scenario: Recovery shown
- **WHEN** last night had HRV 55, resting HR 50 and 6 h 35 min of sleep with score 77, and the 7-day averages are 52 ms within the normal range, 51.6 bpm with 60-day mean 49.4, and 7 h 10 min
- **THEN** the card shows HRV "55 ms", "7-day avg 52" and "Balanced", Resting HR "50 bpm", "7-day avg 52" and "+2 vs normal", and Sleep "6 h 35 min", "7-day avg 7 h 10 min" and score 77

#### Scenario: Recovery without data
- **WHEN** the summary has no HRV and no sleep
- **THEN** the HRV and sleep lines show a dash

### Requirement: HRV status
The HRV status SHALL compare the 7-day average with the HRV range (Garmin's balanced range when known, else the 60-day mean ± one standard deviation): "Low" below or "High" above in the warning color, "Balanced" inside in the success color, and "No baseline" in the muted color without an average or range.

#### Scenario: Low HRV
- **WHEN** the 7-day average is 41 and the baseline 52 with SD 6
- **THEN** the status is "Low" in the warning color

#### Scenario: No baseline yet
- **WHEN** there is no HRV range
- **THEN** the status is "No baseline" in the muted color

### Requirement: Week sport groups
The week card SHALL group sports as "All run" (run, trail run), "All ride" (every ride sport, indoor included), "Orienteering", "Padel", "Disc golf", "Winter" (ice skating, Nordic ski) and "Other", listed by load, highest first. Each group SHALL have its own color for its row marker and its segment of a horizontal load bar sized by its share of the week's load.

#### Scenario: Run and trail run together
- **WHEN** a week has a run with load 50 and a trail run with load 30
- **THEN** one "All run" row shows load 80

#### Scenario: Orienteering on its own
- **WHEN** a week has a run and an orienteering session
- **THEN** "All run" and "Orienteering" are separate rows in different colors

#### Scenario: Other sports
- **WHEN** a week has a strength session and a swim
- **THEN** both count in one "Other" row

#### Scenario: Segments by group
- **WHEN** a week has load 300: Run 150, Trail run 30, Ride 120
- **THEN** its bar has an All run segment of 60% and an All ride segment of 40%

#### Scenario: Winter sports
- **WHEN** a week has an ice skating and a Nordic ski session
- **THEN** one "Winter" row shows both

## REMOVED Requirements

### Requirement: Animated backdrop
**Reason**: The trial is over: the moving gradient and translucent cards did not please in daily use.
**Migration**: None. Pages have a plain background and opaque cards (app-shell / Shared cards).
