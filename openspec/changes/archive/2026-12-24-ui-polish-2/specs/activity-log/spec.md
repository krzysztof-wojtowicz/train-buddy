## ADDED Requirements

### Requirement: Detail shown with its map
When the activity has a GPS track, the detail screen SHALL keep its loading placeholders until the map is ready, then show the header, summary, map and the rest of the detail at once. An activity without a track SHALL be shown as soon as it is known to have none. A failed load or a map not ready within 5 s SHALL NOT keep the detail hidden.

#### Scenario: Detail waits for the map
- **WHEN** a GPS run's detail and streams have arrived and the map is not ready yet
- **THEN** the detail placeholders are still shown and no header or summary value is visible

#### Scenario: Everything at once
- **WHEN** the map then reports ready
- **THEN** the header, summary and map are shown in the same update

#### Scenario: No track, no wait
- **WHEN** the detail of an indoor ride without position arrives
- **THEN** the header and summary are shown without waiting for a map

#### Scenario: Map fails
- **WHEN** the map module fails to load for a GPS run
- **THEN** the detail is shown without the map

#### Scenario: Map slow to load
- **WHEN** the map of a GPS run is not ready 5 s after the streams arrived
- **THEN** the detail is shown with the map still loading in its slot
