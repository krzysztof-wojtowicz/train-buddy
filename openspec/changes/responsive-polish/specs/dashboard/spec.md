# Spec Delta

## MODIFIED Requirements

### Requirement: Fitness chart
The Dashboard SHALL chart daily CTL, ATL and TSB with daily load bars over 4 weeks, 3 months (default) or 1 year ending today, followed by the projection, in one card with the form tiles above it (the form widget) and without a legend. The range toggle SHALL sit in the Dashboard header next to the title; below 768 px the title and "Today" share the first row and the toggle spans the page below them. Dates SHALL never show a time of day.

#### Scenario: Default range
- **WHEN** the user opens the Dashboard
- **THEN** the past part of the chart covers the last 3 months

#### Scenario: Change range
- **WHEN** the user picks 1 year
- **THEN** the chart shows the last year without a page reload

#### Scenario: Dates without time
- **WHEN** the user hovers a day at any range
- **THEN** the shown date and axis labels contain no time of day

#### Scenario: One widget without legend
- **WHEN** the Dashboard is opened
- **THEN** the three tiles and the chart are in one card and no legend is shown

#### Scenario: Toggle in the header
- **WHEN** the user opens the Dashboard
- **THEN** the range toggle is in the header with the "Dashboard" title, not in a card

#### Scenario: Header on a phone
- **WHEN** the Dashboard is opened on a 402 px viewport
- **THEN** "Today" is in the row of the title and the toggle is below them, as wide as the page

### Requirement: Animated range change
After new range data loads, the fitness chart SHALL animate its visible dates to the new range in under 400 ms (zoom out when growing, in when shrinking), and switch without animation under reduced motion.

#### Scenario: Range grows zooms out
- **WHEN** the user switches from 3 months to 1 year and the data has loaded
- **THEN** the chart zooms out to the last year without a page reload

#### Scenario: Range shrinks zooms in
- **WHEN** the user switches from 1 year to 4 weeks
- **THEN** the chart zooms in to the last 4 weeks

#### Scenario: Reduced motion
- **WHEN** the user prefers reduced motion and picks another range
- **THEN** the chart shows it without animation

### Requirement: Recovery card
The Dashboard SHALL show a Recovery card that opens the Health screen. Its main figure SHALL be the readiness gauge (readiness / Readiness gauge). Beside it SHALL be HRV in ms, resting HR in bpm and sleep duration in one layout, as three columns in a wide card and three lines in a narrow one: the newest value, the 7-day average, and its state: the HRV status, the whole-number resting HR difference to the 60-day mean labelled "vs normal", and the sleep score. Missing values SHALL show a dash.

#### Scenario: Recovery shown
- **WHEN** last night had HRV 55, resting HR 50 and 6 h 35 min of sleep with score 77, and the 7-day averages are 52 ms within the normal range, 51.6 bpm with 60-day mean 49.4, and 7 h 10 min
- **THEN** the card shows HRV "55 ms", "7-day avg 52" and "Balanced", Resting HR "50 bpm", "7-day avg 52" and "+2 vs normal", and Sleep "6 h 35 min", "7-day avg 7 h 10 min" and score 77

#### Scenario: Recovery without data
- **WHEN** the summary has no HRV and no sleep
- **THEN** the HRV and sleep lines show a dash

#### Scenario: Open Health from the Dashboard
- **WHEN** the user presses the Recovery card
- **THEN** the Health screen opens at `/health`

#### Scenario: Score shown
- **WHEN** readiness is 79
- **THEN** the card shows 79 and "Ready"

#### Scenario: Provisional
- **WHEN** readiness is 68 without an HRV range
- **THEN** the card shows 68, "Moderate" and "Provisional"

#### Scenario: Layout by width
- **WHEN** the card is shown on a 1512 px and on a 402 px viewport
- **THEN** the gauge and the three metrics are four equal columns on the first, and the gauge is left of three lines on the second

#### Scenario: Readiness unavailable
- **WHEN** the readiness request fails
- **THEN** the card still shows HRV, resting HR and sleep

### Requirement: Last activity card
The Dashboard SHALL show a card with the newest activity, linking as a whole to it: name, sport family marker and sport icon in the family color, local date, moving time, distance (omitted if missing), load, and RPE and feel, or "RPE and feel not set" when both are missing. Its values SHALL follow activity-log / Activity values stay whole. It SHALL show a small activity profile and, with GPS, the track thumbnail (line only, family color, no map).

#### Scenario: Newest activity shown
- **WHEN** the newest activity is "Morning Run" on 20 December 2026 with 52 min, 10.2 km and load 64
- **THEN** the card shows "Morning Run", a run-colored marker, the date, 52 min, 10.2 km and 64

#### Scenario: Card opens the activity
- **WHEN** the user clicks the card
- **THEN** the activity's page opens

#### Scenario: Activity without distance
- **WHEN** the newest activity has no distance
- **THEN** the card shows moving time and load and no distance

#### Scenario: Track thumbnail
- **WHEN** the newest activity has a GPS track
- **THEN** the card shows its profile and its line without a map background

#### Scenario: No track
- **WHEN** the newest activity has no GPS track
- **THEN** the card shows its profile and no thumbnail

#### Scenario: Feedback shown
- **WHEN** the newest activity has RPE 6 and feel 4
- **THEN** the card shows 6/10 and the face of feel 4

#### Scenario: Feedback partly set
- **WHEN** the newest activity has RPE 6 and no feel
- **THEN** the card shows 6/10 only

#### Scenario: Feedback not set
- **WHEN** the newest activity has neither RPE nor feel
- **THEN** the card shows "RPE and feel not set"

#### Scenario: Gravel icon on Last activity
- **WHEN** the newest activity is a `gravel_ride`
- **THEN** the card shows the gravel ride icon in the ride color next to the ride-colored marker

## ADDED Requirements

### Requirement: Activity card layout
An activity card SHALL place its profile and track thumbnail by its own width. In a card narrower than 34rem the thumbnail SHALL be on the right beside the date and the profile SHALL span the card below the values; from 34rem the profile and then the thumbnail SHALL be on the right of the text.

#### Scenario: Narrow card
- **WHEN** the card of an activity with GPS is narrower than 34rem
- **THEN** the thumbnail is beside the date and the profile spans the card below the values

#### Scenario: Wide card
- **WHEN** the same card is at least 34rem wide
- **THEN** the profile and then the thumbnail are on the right of the text
