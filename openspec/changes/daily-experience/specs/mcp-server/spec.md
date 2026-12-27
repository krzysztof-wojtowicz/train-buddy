# Spec Delta

## ADDED Requirements

### Requirement: Daily state in the training context
The training context SHALL also hold the readiness score with its level, parts and provisional mark, the check-ins of the last 7 days, and the newest VO2 max. Its guidance SHALL tell the client to respect illness or injury when planning.

#### Scenario: Ill athlete
- **WHEN** today's check-in reports illness with the note "Fever"
- **THEN** the context holds the flag, the note and a readiness of at most 24

#### Scenario: No check-ins
- **WHEN** nothing was checked in
- **THEN** the list is empty and the answer is valid
