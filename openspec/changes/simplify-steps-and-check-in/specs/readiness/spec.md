# Spec Delta

## MODIFIED Requirements

### Requirement: Illness or injury limits readiness
While a season event of type `illness` covers the day, the score SHALL be at most 24.

#### Scenario: Ill with good values
- **WHEN** the parts give 82 and an illness event covers today
- **THEN** the score is 24 and the level "Very low"

#### Scenario: Illness over
- **WHEN** an illness event ended yesterday
- **THEN** the score is not limited
