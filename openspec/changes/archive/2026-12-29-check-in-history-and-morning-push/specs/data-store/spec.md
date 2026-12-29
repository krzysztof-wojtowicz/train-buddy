# Spec Delta

## ADDED Requirements

### Requirement: Concurrent writes wait
A write made while another one is in progress SHALL wait for it and then succeed, without losing either. Reads SHALL NOT wait for writes. No write SHALL be held up by a request to an external service.

#### Scenario: Save during a sync
- **WHEN** a save reads data, a sync stores data, and the save then writes
- **THEN** both are stored and the save reports no error

#### Scenario: Read during a write
- **WHEN** a client reads while a sync is storing data
- **THEN** it gets the last committed data at once

#### Scenario: Slow download
- **WHEN** the sync is waiting for an activity file from intervals.icu and the user saves a check-in
- **THEN** the check-in is saved without waiting for the download
