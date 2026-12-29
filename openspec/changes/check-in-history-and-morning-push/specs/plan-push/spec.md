# Spec Delta

## ADDED Requirements

### Requirement: Edits during a push
A push SHALL record what it sent, not what is stored by the time the answer arrives, and SHALL NOT keep other saves waiting for intervals.icu.

#### Scenario: Workout changed while it is sent
- **WHEN** a workout is renamed after its request was sent and before the answer arrives
- **THEN** the rename is kept and the week reports `not_pushed`

#### Scenario: Workout deleted while it is created
- **WHEN** a never-pushed workout is deleted while its event is being created
- **THEN** no event of it stays in intervals.icu
