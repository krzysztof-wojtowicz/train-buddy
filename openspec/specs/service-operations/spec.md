# service-operations Specification

## Purpose

Defines how the train-buddy service is configured, started, observed and deployed. Covers both local development and the self-hosted home server.

## Requirements

### Requirement: Environment-based configuration
The service SHALL read its runtime configuration from environment variables, optionally loaded from a `.env` file. Configuration includes at least the data directory, the listen address and port, and the log level. Every setting SHALL have a documented default that is safe for local development.

#### Scenario: Start with defaults
- **WHEN** the service starts with no configuration variables set
- **THEN** it starts successfully using the documented defaults, including a local data directory

#### Scenario: Override data directory
- **WHEN** the data directory variable is set to a custom path
- **THEN** the service stores its database and raw files under that path

#### Scenario: Invalid configuration
- **WHEN** a configuration value cannot be parsed (e.g. a non-numeric port)
- **THEN** the service refuses to start and logs an error naming the invalid setting

### Requirement: Health endpoint
The service SHALL expose an unauthenticated HTTP health endpoint. It reports the application version, whether the database is reachable, and the current schema migration revision.

#### Scenario: Healthy service
- **WHEN** a client requests the health endpoint and the database is reachable
- **THEN** the response has status 200 and includes the version, `database: ok` and the schema revision

#### Scenario: Database unavailable
- **WHEN** a client requests the health endpoint and the database cannot be opened
- **THEN** the response has status 503 and indicates the database failure

### Requirement: Structured logging
The service SHALL write logs to standard output. In production mode each log entry SHALL be a single-line JSON object with timestamp, level, logger name and message. In development mode logs SHALL be human-readable.

#### Scenario: Production log format
- **WHEN** the service runs in production mode and handles a request
- **THEN** each emitted log line on stdout is valid JSON containing timestamp, level and message

### Requirement: Single-process serving
One service process SHALL serve both the JSON API under the `/api` path prefix and the built frontend. Any non-API path that does not match a static file SHALL return the frontend entry page, so client-side routing works.

#### Scenario: Deep link to a frontend route
- **WHEN** a browser requests a non-API path such as `/activities`
- **THEN** the service responds with the frontend entry page

#### Scenario: Unknown API route
- **WHEN** a client requests an undefined path under `/api`
- **THEN** the service responds with a 404 JSON error, not the frontend page

### Requirement: Containerized deployment
The project SHALL provide a container image for x86_64 Linux and a Compose definition. Together they run the service with the data directory mounted as a persistent volume, so that data survives container rebuilds and restarts.

#### Scenario: Data survives redeploy
- **WHEN** the container is rebuilt from a new image and restarted with the same volume
- **THEN** all previously stored data is still available

#### Scenario: Restart after host reboot
- **WHEN** the host machine reboots
- **THEN** the service starts again automatically without manual intervention

### Requirement: Local development without containers
The project SHALL support running backend and frontend natively on macOS for development. The frontend dev server SHALL proxy API calls to the backend.

#### Scenario: Developer starts the stack locally
- **WHEN** a developer runs the documented backend and frontend dev commands
- **THEN** the app is reachable in the browser with hot reload and working API calls
