# data-store Specification

## Purpose

How data is persisted: the database, schema migrations, the raw file layout, and the raw / normalized / derived split that keeps derived data rebuildable.

## Requirements

### Requirement: Single-file relational database
The service SHALL store all structured data in one SQLite file in the data directory, with write-ahead logging and foreign keys enforced.

#### Scenario: Database created on first start
- **WHEN** the service starts without a database file
- **THEN** it creates it and migrates the schema to the latest revision

#### Scenario: Foreign key violation rejected
- **WHEN** a write references a non-existent row
- **THEN** the write fails and no partial data is stored

### Requirement: Versioned schema migrations
Schema changes SHALL be ordered, versioned migrations applied on startup before serving requests. A failed migration SHALL stop the service from starting.

#### Scenario: Upgrade applies pending migrations
- **WHEN** a newer service starts on an older database revision
- **THEN** it applies the missing migrations in order, then serves

#### Scenario: Failed migration blocks startup
- **WHEN** a migration fails during startup
- **THEN** the service exits with an error and the database stays at the last applied revision

### Requirement: Data directory layout
The data directory SHALL hold the database file and a `raw/` tree of original source files by kind and date (e.g. `raw/fit/YYYY/MM/<id>.fit`), with subdirectories created on demand.

#### Scenario: Raw file stored under dated path
- **WHEN** a raw file for an item dated 2026-12-03 is stored
- **THEN** it is written under `raw/<kind>/2026/12/`

### Requirement: Raw data is immutable
Raw source data (original files and verbatim API payloads) SHALL never be modified in place; a newer source version SHALL replace the stored copy as a whole.

#### Scenario: Re-import replaces raw payload
- **WHEN** an item is fetched again with changed content
- **THEN** the raw payload is replaced as a whole; partial edits are not possible

### Requirement: Derived data is rebuildable
Derived data (aggregates, load series, records, thumbnails) SHALL be computable solely from raw and normalized data, and the system SHALL be able to discard and recompute it.

#### Scenario: Full recompute matches incremental result
- **WHEN** all derived data is deleted and recomputed
- **THEN** it equals the incrementally produced data

### Requirement: Consistent backup
The system SHALL provide a documented way to take a consistent backup of the database and data directory while running.

#### Scenario: Backup while running
- **WHEN** a backup is taken while the service handles requests
- **THEN** the backup opens without corruption and holds all data committed up to that moment
