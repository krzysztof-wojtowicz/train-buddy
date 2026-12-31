# Spec Delta

## ADDED Requirements

### Requirement: Temporary source values are not measurements
A resting heart rate or weight that intervals.icu marks as temporary SHALL count as not reported everywhere in the app. The source payload SHALL be kept unchanged. Records stored before SHALL be corrected when the service starts with this version.

#### Scenario: Temporary resting heart rate
- **WHEN** a day arrives with resting heart rate 65 marked as temporary and 7 h sleep
- **THEN** its record has no resting heart rate and sleep 25200 s

#### Scenario: Temporary weight
- **WHEN** a day arrives with a weight marked as temporary
- **THEN** its record has no weight

#### Scenario: Measured value
- **WHEN** a day arrives with resting heart rate 57 not marked as temporary
- **THEN** its record has resting heart rate 57

#### Scenario: Stored placeholder corrected
- **WHEN** the service starts with a stored day whose payload marks resting heart rate 58 as temporary
- **THEN** that day has no resting heart rate, and its steps and floors are unchanged
