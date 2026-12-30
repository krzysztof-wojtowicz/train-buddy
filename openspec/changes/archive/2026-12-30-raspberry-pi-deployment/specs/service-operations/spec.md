# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Containerized deployment
The project SHALL provide a 64-bit ARM Linux container image and a Compose definition that mount the data directory as a persistent volume.

#### Scenario: Data survives redeploy
- **WHEN** the container is rebuilt from a new image and restarted with the same volume
- **THEN** all stored data is still available

#### Scenario: Restart after host reboot
- **WHEN** the host reboots
- **THEN** the service starts again automatically
