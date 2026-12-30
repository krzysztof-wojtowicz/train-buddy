# Spec Delta

## ADDED Requirements

### Requirement: Push only in production
A push SHALL be refused, sending nothing, when the service does not run in production mode. Reading from intervals.icu SHALL work in every mode.

#### Scenario: Push from a development instance
- **WHEN** a client pushes a week, over the API or MCP, to a service in development mode with credentials configured
- **THEN** no request is sent, the week stays `not_pushed` and the error says that pushing works only in production

#### Scenario: Sync from a development instance
- **WHEN** a service in development mode has credentials configured
- **THEN** it syncs activities and wellness as usual
