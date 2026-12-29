# Spec Delta

## ADDED Requirements

### Requirement: Check-in history
The service SHALL return the stored check-ins of a range of days, oldest first, without entries for days that have none. A range over 366 days or ending before it starts SHALL be rejected with 422.

#### Scenario: Read a range
- **WHEN** check-ins exist for 20 and 22 December and a client reads 19 to 23 December
- **THEN** it gets those two, with answers and notes, 20 December first

#### Scenario: Range too long
- **WHEN** a client reads 400 days
- **THEN** the service answers with a validation error
