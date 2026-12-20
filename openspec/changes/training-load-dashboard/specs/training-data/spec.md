# Spec Delta

## ADDED Requirements

### Requirement: Source training load
The system SHALL store, as part of the normalized activity, the training load intervals.icu calculated for it and which of its power, pace or heart-rate loads that value came from. They are replaced whenever the activity is imported again and SHALL also be filled for activities stored before this requirement existed.

#### Scenario: Source load stored
- **WHEN** an activity is imported with an intervals.icu training load of 22 and a power load of 22
- **THEN** the stored activity holds source load 22 from power

#### Scenario: Source load absent
- **WHEN** an activity is imported without a training load
- **THEN** the stored activity holds no source load

#### Scenario: Existing activities filled on upgrade
- **WHEN** the service is upgraded on a database with activities imported before this change
- **THEN** each of them holds the source load found in its stored raw payload, without contacting the source
