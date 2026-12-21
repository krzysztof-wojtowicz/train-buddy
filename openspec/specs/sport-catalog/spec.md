# sport-catalog Specification

## Purpose

Defines the sports train-buddy understands and how activity types coming from external sources are mapped onto them, so every activity belongs to exactly one known sport.

## Requirements

### Requirement: Built-in sport catalog
The system SHALL provide a built-in catalog of sports, each with a stable key, an English display name and a sport family. The catalog SHALL include at least: `run`, `trail_run`, `ride` (shown as "Road ride"), `mtb_ride`, `gravel_ride`, `indoor_ride`, `swim`, `padel`, `disc_golf`, `strength`, `mobility`, `yoga`, `orienteering` and a fallback `other`.

#### Scenario: Catalog available after first start
- **WHEN** the service starts on an empty database
- **THEN** all built-in sports are available through the API with their keys, names and families

#### Scenario: Catalog is stable across upgrades
- **WHEN** the service is upgraded
- **THEN** existing sport keys keep their meaning and records referencing them stay valid

#### Scenario: Ride kinds
- **WHEN** a client reads the catalog
- **THEN** `ride` is named "Road ride", `mtb_ride` "MTB ride" and `gravel_ride` "Gravel ride", all in family `ride` with a GPS track, and `yoga` is named "Yoga" in family `gym`, indoor without GPS

### Requirement: Sport attributes
Each sport SHALL declare whether it typically has GPS data and whether it counts as indoor. Downstream features rely on these attributes, e.g. to decide whether to show a map or to tag planned workouts as indoor.

#### Scenario: Indoor ride attributes
- **WHEN** a client reads the `indoor_ride` sport
- **THEN** it is marked as indoor and as having no GPS track

#### Scenario: Orienteering attributes
- **WHEN** a client reads the `orienteering` sport
- **THEN** it is marked as outdoor with a GPS track

### Requirement: External type mapping
The system SHALL map external activity type identifiers (per source, e.g. intervals.icu types) onto catalog sports using a stored mapping table. The table comes with defaults and the user SHALL be able to edit it.

#### Scenario: Known external type
- **WHEN** an external type that has a mapping entry (e.g. intervals.icu `VirtualRide`) is resolved
- **THEN** the mapped catalog sport (`indoor_ride`) is returned

#### Scenario: Unknown external type
- **WHEN** an external type with no mapping entry is resolved
- **THEN** the sport `other` is returned and the unmapped type is recorded so the user can map it later

#### Scenario: User overrides a mapping
- **WHEN** the user changes the mapping of an external type to a different sport
- **THEN** subsequent resolutions of that type return the new sport

### Requirement: Ride kind and yoga mappings
The default mapping SHALL map intervals.icu `MountainBikeRide` to `mtb_ride`, `GravelRide` to `gravel_ride` and `Yoga` to `yoga`. On upgrade, a mapping of one of these types that still points at its previous default (`ride` or `mobility`) SHALL move to the new sport. A mapping the user changed to another sport and every per-activity sport override SHALL stay as they are.

#### Scenario: Gravel ride after upgrade
- **WHEN** the service is upgraded and a `GravelRide` activity without an override is read
- **THEN** its sport is `gravel_ride`

#### Scenario: User mapping kept
- **WHEN** the user had mapped `Yoga` to `strength` before the upgrade
- **THEN** after the upgrade `Yoga` still maps to `strength`

#### Scenario: Override kept
- **WHEN** a `MountainBikeRide` activity had its sport overridden to `ride` before the upgrade
- **THEN** after the upgrade its sport is still `ride`
