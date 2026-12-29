# readiness Specification

## Purpose

One daily score from 0 to 100 for how ready the athlete is to train, computed by the app from recovery, load and the athlete's own check-in.

## Requirements

### Requirement: Readiness score
`GET /readiness?today` SHALL return a whole score from 0 to 100 as the weighted mean of its present parts: HRV 30, sleep 30, load 20, resting heart rate 10 and check-in 10. It SHALL also return each part with its own 0-100 score, or none when its input is missing. Without both HRV and sleep there SHALL be no score.

#### Scenario: All parts
- **WHEN** the parts score HRV 90, sleep 80, load 70, resting heart rate 60 and check-in 50
- **THEN** the score is 76

#### Scenario: Missing part
- **WHEN** the same day has no check-in
- **THEN** the score is 79, from the other four parts

#### Scenario: Nothing to go by
- **WHEN** there is neither HRV nor sleep
- **THEN** there is no score

### Requirement: Part scores
HRV SHALL be scored by the 7-day average against the HRV range, sleep by the newest night of today or yesterday, load by the form of yesterday, resting heart rate by its difference to the 60-day mean, and the check-in by the mean of its answers.

#### Scenario: Good sleep
- **WHEN** last night has a sleep score of 91
- **THEN** the sleep part is 91

#### Scenario: Sleep without a score
- **WHEN** last night has 6 h of sleep and no sleep score
- **THEN** the sleep part is 75

#### Scenario: Low HRV
- **WHEN** the 7-day HRV average is below the HRV range
- **THEN** the HRV part is lower than for an average inside it

#### Scenario: Tired from training
- **WHEN** yesterday's form was -30
- **THEN** the load part is 30

#### Scenario: Training today
- **WHEN** today's ride is synced
- **THEN** the load part is unchanged

### Requirement: Provisional score
The score SHALL be marked provisional while the HRV, sleep, load or resting heart rate part is missing. A missing check-in SHALL NOT make it provisional.

#### Scenario: No HRV range yet
- **WHEN** there is no HRV range
- **THEN** the score is provisional

#### Scenario: Morning before the check-in
- **WHEN** only the check-in is missing
- **THEN** the score is not provisional

### Requirement: Illness or injury limits readiness
While a season event of type `illness` covers the day, the score SHALL be at most 24.

#### Scenario: Ill with good values
- **WHEN** the parts give 82 and an illness event covers today
- **THEN** the score is 24 and the level "Very low"

#### Scenario: Illness over
- **WHEN** an illness event ended yesterday
- **THEN** the score is not limited

### Requirement: Readiness levels
The score SHALL have a level: "Ready" from 75, "Moderate" from 50, "Low" from 25 and "Very low" below, shown as text as well as color.

#### Scenario: Level limits
- **WHEN** the score is 75, 74, 50, 49, 25 or 24
- **THEN** the level is Ready, Moderate, Moderate, Low, Low or Very low

### Requirement: Readiness gauge
The Recovery card and the Today screen SHALL show readiness as one shared gauge: an arc filled in proportion to the score in the color of its level, with the score and the level as text inside, and "Provisional" when it is. Without a score the arc SHALL be empty with a dash.

#### Scenario: Ready
- **WHEN** readiness is 79
- **THEN** 79% of the arc is filled in the color of "Ready", with "79" and "Ready" inside

#### Scenario: Very low
- **WHEN** readiness is 18 and provisional
- **THEN** 18% of the arc is filled in the color of "Very low", and "Provisional" is shown

#### Scenario: No score
- **WHEN** there is no readiness score
- **THEN** the arc is empty and a dash is shown

#### Scenario: Screen reader
- **WHEN** a screen reader reaches the gauge
- **THEN** it reads the score out of 100 and the level
