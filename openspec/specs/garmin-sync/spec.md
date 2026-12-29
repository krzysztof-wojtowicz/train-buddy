# garmin-sync Specification

## Purpose

Optional daily metrics read from the athlete's own Garmin account through Garmin's official Personal API, next to intervals.icu.

## Requirements

### Requirement: Garmin key from local configuration
The service SHALL read Garmin only when `TB_GARMIN_API_KEY` is set. The key and the access tokens obtained with it SHALL NOT appear in logs, API answers or stored data. Without the key everything else SHALL work unchanged.

#### Scenario: No key
- **WHEN** the service starts without the Garmin key
- **THEN** no request goes to Garmin and Settings shows Garmin as "Not configured"

#### Scenario: Key stays secret
- **WHEN** a Garmin request fails
- **THEN** neither the log nor the status holds the key or a token

### Requirement: Daily Garmin metrics
The service SHALL store per day the running and cycling VO2 max and the balanced HRV range that Garmin reports, with the source payload. The first run SHALL read the last 365 days, later runs, at most every 3 hours, the 7 days before the last successful run and everything since, 365 days at most. Reading a day again SHALL replace it.

#### Scenario: First run
- **WHEN** Garmin is read for the first time
- **THEN** VO2 max and HRV ranges of the last 365 days are stored

#### Scenario: Gap after an outage
- **WHEN** the last successful run was 20 days ago
- **THEN** the next run also reads the days missed since then

#### Scenario: Updated day
- **WHEN** Garmin reports a new running VO2 max for a stored day
- **THEN** that day holds the new value once

#### Scenario: No data
- **WHEN** Garmin answers that a period has no data
- **THEN** nothing is stored for it and the run succeeds

### Requirement: Garmin access tokens
The service SHALL exchange the key for an access token, use it until it is refused, and then exchange the key once more.

#### Scenario: Token expired
- **WHEN** a stored token is refused with 401
- **THEN** the service gets a new token and repeats the request

#### Scenario: Key rejected
- **WHEN** the new token cannot be obtained or is refused too
- **THEN** the run stops and the status says "Garmin key rejected or expired"

### Requirement: Garmin failures stay isolated
A Garmin failure SHALL be recorded on its own and SHALL NOT change the result of the intervals.icu sync, stop the background worker or remove stored values.

#### Scenario: Garmin down
- **WHEN** Garmin answers with errors while intervals.icu works
- **THEN** the sync state is "Up to date", the Garmin status shows the error and stored VO2 max is still shown

#### Scenario: Rate limited
- **WHEN** Garmin answers 429
- **THEN** the run stops and the next one is tried after the regular interval

### Requirement: Garmin status in Settings
The Sync card SHALL show Garmin in one line named "Garmin", beside the one of intervals.icu and in the same form: not configured with the name of the setting, the last successful read, or the last error.

#### Scenario: Connected
- **WHEN** the last Garmin read succeeded at 07:10
- **THEN** the line shows Garmin with 07:10

#### Scenario: Not configured
- **WHEN** no Garmin key is set
- **THEN** the line says "Not configured" and names `TB_GARMIN_API_KEY`
