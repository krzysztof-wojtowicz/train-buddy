# Spec Delta

## ADDED Requirements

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
