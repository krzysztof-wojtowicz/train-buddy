# Spec Delta

## MODIFIED Requirements

### Requirement: Sport filter picker
The sport filter SHALL be a single-choice picker with "All sports" and the catalog sports grouped under their family, each with icon and family color. Picking a family header SHALL filter by the family; picking a sport by that sport.

#### Scenario: Pick a sport
- **WHEN** the user picks Gravel ride
- **THEN** only gravel rides are listed and the picker shows Gravel ride

#### Scenario: Pick a family
- **WHEN** the user picks the Ride family header
- **THEN** all ride-family activities are listed and the picker shows the Ride family

#### Scenario: Back to all
- **WHEN** the user picks "All sports"
- **THEN** the sport filter is cleared

#### Scenario: Popup stays in the viewport
- **WHEN** the user opens a sport or date-range picker near the bottom or right edge
- **THEN** on a desktop its popup opens upward, scrolls or aligns right to stay inside the viewport and is at least as wide as its trigger, and on a phone it is a bottom sheet

#### Scenario: Last sport on a phone
- **WHEN** the user opens the sport picker of the filter or of an activity's edit mode on a 402 px viewport and scrolls to its end
- **THEN** the last sport is above the navigation and can be picked
