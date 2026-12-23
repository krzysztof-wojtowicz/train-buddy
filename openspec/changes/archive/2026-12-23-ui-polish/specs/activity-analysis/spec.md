## MODIFIED Requirements

### Requirement: Plan view in the laps card
The Plan view SHALL show the planned workout profile above the done profile of the paired source (when approximate: device, else detected), both scaled to one time axis. It SHALL NOT show a totals line comparing planned and done duration and load.

#### Scenario: Two profiles on one axis
- **WHEN** a 60 min workout is done in 66 min
- **THEN** the planned profile spans 60/66 of the width of the done profile

#### Scenario: Totals line
- **WHEN** the Plan view of a run with a plan of 1:05 and load 62 is shown
- **THEN** no "Planned" or "Done" totals text is shown
