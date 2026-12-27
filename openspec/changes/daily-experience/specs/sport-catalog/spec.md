# Spec Delta

## ADDED Requirements

### Requirement: Winter sports
The catalog SHALL have `ice_skating` ("Ice skating") and `nordic_ski` ("Nordic ski", skating style) in the family `winter`, both outdoor with GPS, with their own icons and one family color. They SHALL be offered wherever a sport is picked, show speed instead of pace and take heart-rate targets.

#### Scenario: Read the catalog
- **WHEN** a client reads the catalog
- **THEN** both sports are in family `winter`, outdoor with GPS

#### Scenario: Plan a ski session
- **WHEN** the user plans a 60 min Nordic ski workout at heart-rate zone 2
- **THEN** it is saved with a duration and load, and can be pushed

#### Scenario: Filter by family
- **WHEN** the user opens the sport filter
- **THEN** Winter is offered with both sports

### Requirement: Winter sport mappings
The default mapping SHALL map intervals.icu `IceSkate` to `ice_skating` and `NordicSki` to `nordic_ski`. On upgrade a mapping of these types that was recorded automatically as `other` SHALL move to the new sport; user-changed mappings and overrides SHALL stay.

#### Scenario: Stored activity
- **WHEN** a `NordicSki` activity was imported as `other` before the upgrade
- **THEN** its sport is `nordic_ski` afterwards

#### Scenario: User mapping kept
- **WHEN** the user had mapped `IceSkate` to `mobility`
- **THEN** it still maps to `mobility`

## MODIFIED Requirements

### Requirement: Built-in sport catalog
The system SHALL provide a built-in catalog of sports, each with a stable key, English name and sport family, including at least `run`, `trail_run`, `ride` ("Road ride"), `mtb_ride`, `gravel_ride`, `indoor_ride`, `swim`, `padel`, `disc_golf`, `strength`, `mobility`, `yoga`, `orienteering`, `ice_skating`, `nordic_ski` and the fallback `other`.

#### Scenario: Catalog available after first start
- **WHEN** the service starts on an empty database
- **THEN** all built-in sports are available through the API with keys, names and families

#### Scenario: Catalog is stable across upgrades
- **WHEN** the service is upgraded
- **THEN** existing sport keys keep their meaning and records referencing them stay valid

#### Scenario: Ride kinds
- **WHEN** a client reads the catalog
- **THEN** `ride` is "Road ride", `mtb_ride` "MTB ride" and `gravel_ride` "Gravel ride", all in family `ride` with GPS, and `yoga` is "Yoga" in family `gym`, indoor without GPS
