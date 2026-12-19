# data-store Specification

## Purpose

Defines how train-buddy persists data: the database, schema evolution, the on-disk layout for raw files, and the rules that separate raw, normalized and derived data so derived values can always be rebuilt.

## Requirements

### Requirement: Single-file relational database
The service SHALL store all structured data in one SQLite database file inside the configured data directory. Write-ahead logging SHALL be enabled and foreign keys enforced.

#### Scenario: Database created on first start
- **WHEN** the service starts and no database file exists in the data directory
- **THEN** it creates the database file and brings the schema to the latest revision

#### Scenario: Foreign key violation rejected
- **WHEN** a write references a row that does not exist in the referenced table
- **THEN** the write fails and no partial data is stored

### Requirement: Versioned schema migrations
Schema changes SHALL be delivered as ordered, versioned migrations. On startup the service SHALL apply all pending migrations before accepting requests. If a migration fails, the service SHALL refuse to start.

#### Scenario: Upgrade applies pending migrations
- **WHEN** a newer version of the service starts against a database at an older revision
- **THEN** it applies the missing migrations in order and then starts serving

#### Scenario: Failed migration blocks startup
- **WHEN** a migration fails during startup
- **THEN** the service exits with an error and the database stays at the last successfully applied revision

### Requirement: Data directory layout
The data directory SHALL contain the database file and a `raw/` tree for original source files, organized by kind and date (e.g. `raw/fit/YYYY/MM/<id>.fit`). The service SHALL create missing subdirectories on demand.

#### Scenario: Raw file stored under dated path
- **WHEN** a raw file for an item dated 2026-12-03 is stored
- **THEN** it is written under the `raw/<kind>/2026/12/` directory of the data directory

### Requirement: Raw data is immutable
Raw source data (original files and verbatim external API payloads) SHALL never be modified in place after storage. A newer version from the source SHALL replace the stored copy as a whole.

#### Scenario: Re-import replaces raw payload
- **WHEN** an item is fetched again from its source with changed content
- **THEN** the stored raw payload is replaced as a whole, and partial edits to raw data are not possible

### Requirement: Derived data is rebuildable
Derived data (aggregates, training-load series, records) SHALL be computable solely from raw and normalized data. The system SHALL be able to discard and fully recompute it.

#### Scenario: Full recompute matches incremental result
- **WHEN** all derived data is deleted and recomputed
- **THEN** the result equals the derived data produced incrementally from the same inputs

### Requirement: Consistent backup
The system SHALL provide a documented way to create a consistent backup of the database and data directory while the service is running.

#### Scenario: Backup while running
- **WHEN** a backup is taken while the service is handling requests
- **THEN** the backed-up database opens without corruption and contains all committed data up to the backup moment
