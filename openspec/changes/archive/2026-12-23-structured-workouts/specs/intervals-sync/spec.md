# Spec Delta

## ADDED Requirements

### Requirement: Athlete sport settings
Each sync run SHALL read the athlete's sport settings (thresholds and zones per sport type) from intervals.icu and store them, replacing the stored copy. A failed read SHALL keep the stored copy and SHALL NOT fail the sync.

#### Scenario: Settings stored
- **WHEN** a sync runs and intervals.icu returns run settings with threshold pace 4:00/km
- **THEN** the stored settings hold that threshold pace for run types

#### Scenario: Settings read fails
- **WHEN** a sync runs and the settings request fails
- **THEN** the previous settings stay stored and the activities sync still completes
