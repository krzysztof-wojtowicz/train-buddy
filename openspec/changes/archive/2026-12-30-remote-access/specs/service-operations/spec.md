# service-operations Specification Delta

## ADDED Requirements

### Requirement: Remote access settings
The public host, the Access team and the Access application IDs SHALL be optional settings that are given together.

#### Scenario: Incomplete settings
- **WHEN** only some of them are set
- **THEN** the service refuses to start and logs an error naming the missing ones

### Requirement: No secrets in the logs
The service SHALL NOT log the secret part of the calendar address or an Access token.

#### Scenario: Calendar app reads the feed
- **WHEN** the feed is requested, with the current address or a wrong one
- **THEN** the log line of the request shows the path without its secret part

## MODIFIED Requirements

### Requirement: Health endpoint
The service SHALL expose a health endpoint reporting the app version, database reachability and the schema revision. On the host itself it SHALL need no authentication; under the public host it SHALL need the same login as everything else.

#### Scenario: Healthy service
- **WHEN** a client requests it and the database is reachable
- **THEN** the response is 200 with the version, `database: ok` and the schema revision

#### Scenario: Database unavailable
- **WHEN** a client requests it and the database cannot be opened
- **THEN** the response is 503 and indicates the database failure

#### Scenario: Container health check
- **WHEN** Docker checks the health of the production container without a token
- **THEN** the endpoint answers
