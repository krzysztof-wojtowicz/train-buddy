# Spec Delta

## ADDED Requirements

### Requirement: Stored steady segments are converted
When the service is upgraded, no stored segment and no correction SHALL keep the type `steady`: segments SHALL take the type the current classification gives them, and a correction to `steady` SHALL be removed, so its segment shows the computed type. Other corrections SHALL stay.

#### Scenario: Old activity
- **WHEN** an activity stored before the upgrade had only steady segments in zone 2
- **THEN** its detail shows them as warm-ups right after the upgrade, without a new download

#### Scenario: Corrected to steady
- **WHEN** a lap in zone 4 had been corrected to steady and another one to rest
- **THEN** the first shows a computed interval, not marked corrected, and the second is still a corrected rest

## MODIFIED Requirements

### Requirement: Segment classification
Both sources SHALL be typed by one rule. Low means zone 1-2, work means zone 3 or higher. Work segments are `interval`. With no work segment every segment is `warmup`. Otherwise leading low segments are `warmup`, trailing low ones `cooldown` and low ones between work `rest`. A segment without intensity is `other`.

#### Scenario: Steady run
- **WHEN** a run's segments are all zone 2
- **THEN** every segment is warmup

#### Scenario: Intervals
- **WHEN** segments are zone 1 for 10 min, five times zone 5 with zone 1 between them, then zone 1 for 13 min
- **THEN** the types are warmup, five intervals with four rests between them, then cooldown

#### Scenario: Single tempo block
- **WHEN** segments are zone 1 for 10 min, zone 3 for 20 min and zone 1 for 10 min
- **THEN** the types are warmup, interval and cooldown

#### Scenario: Long easy start
- **WHEN** segments are zone 2 for 45 min, then zone 5 for 5 min, then zone 2 for 10 min
- **THEN** the types are warmup, interval and cooldown

#### Scenario: Unknown intensity
- **WHEN** a strength session has one segment without intensity
- **THEN** it is other
