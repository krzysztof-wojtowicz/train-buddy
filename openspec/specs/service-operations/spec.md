# service-operations Specification

## Purpose

How the service is configured, started, observed and deployed, locally and on the home server.

## Requirements

### Requirement: Environment-based configuration
The service SHALL read its configuration from environment variables, optionally from a `.env` file, including at least the data directory, listen address and port, and log level. Every setting SHALL have a documented default safe for local development.

#### Scenario: Start with defaults
- **WHEN** the service starts with no configuration set
- **THEN** it starts with the documented defaults, including a local data directory

#### Scenario: Override data directory
- **WHEN** the data directory variable is set to a custom path
- **THEN** the database and raw files are stored there

#### Scenario: Invalid configuration
- **WHEN** a value cannot be parsed (e.g. a non-numeric port)
- **THEN** the service refuses to start and logs an error naming the setting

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

### Requirement: Structured logging
The service SHALL log to stdout: single-line JSON (timestamp, level, logger name, message) in production, human-readable in development.

#### Scenario: Production log format
- **WHEN** the service handles a request in production mode
- **THEN** each log line on stdout is valid JSON with timestamp, level and message

### Requirement: Single-process serving
One process SHALL serve the JSON API under `/api`, the MCP server at `/mcp` and the built frontend; any other path not matching a static file SHALL return the frontend entry page.

#### Scenario: Deep link to a frontend route
- **WHEN** a browser requests a non-API path such as `/activities`
- **THEN** the frontend entry page is returned

#### Scenario: Unknown API route
- **WHEN** a client requests an undefined path under `/api`
- **THEN** the service answers 404 with a JSON error, not the frontend page

#### Scenario: MCP path is not a frontend route
- **WHEN** a browser opens `/mcp`
- **THEN** the MCP server answers, not the frontend entry page

### Requirement: Containerized deployment
The project SHALL provide a 64-bit ARM Linux container image and a Compose definition that mount the data directory as a persistent volume.

#### Scenario: Data survives redeploy
- **WHEN** the container is rebuilt from a new image and restarted with the same volume
- **THEN** all stored data is still available

#### Scenario: Restart after host reboot
- **WHEN** the host reboots
- **THEN** the service starts again automatically

### Requirement: Local development without containers
The project SHALL support running backend and frontend natively on macOS, with the frontend dev server proxying API calls to the backend.

#### Scenario: Developer starts the stack locally
- **WHEN** a developer runs the documented backend and frontend dev commands
- **THEN** the app works in the browser with hot reload and API calls

### Requirement: Off-site backup
The project SHALL provide a backup command that stores an encrypted, consistent copy of the database and the raw files in object storage outside the host, while the service keeps running. It SHALL keep the last 14 daily and 12 monthly copies and SHALL store unchanged files only once.

#### Scenario: Backup while the service runs
- **WHEN** the backup command runs while the service is up
- **THEN** a new copy exists off the host and the service answered throughout

#### Scenario: Old copies are removed
- **WHEN** a backup finishes and copies beyond 14 daily and 12 monthly ones exist
- **THEN** the surplus copies are removed

#### Scenario: Backup fails
- **WHEN** the database copy or the upload fails
- **THEN** the command exits with an error and removes no older copy

#### Scenario: Restore on a clean host
- **WHEN** the latest copy is restored into an empty volume following the documented steps
- **THEN** the service starts with the stored data and the database passes an integrity check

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
