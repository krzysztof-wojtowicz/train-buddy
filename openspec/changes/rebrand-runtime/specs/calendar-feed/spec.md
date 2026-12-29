# Spec Delta

## ADDED Requirements

### Requirement: Calendar name
The feed SHALL name its calendar "runtime". The name SHALL NOT be part of the identity of an event.

#### Scenario: Subscribed calendar
- **WHEN** a calendar app subscribes to the feed
- **THEN** the feed offers the calendar name "runtime"

#### Scenario: Subscribed before the rename
- **WHEN** a calendar subscribed under the old product name refreshes
- **THEN** every workout keeps its event identifier, so none is duplicated
