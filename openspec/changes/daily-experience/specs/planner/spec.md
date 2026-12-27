# Spec Delta

## MODIFIED Requirements

### Requirement: Activity tiles in the week
Activity cards (Planner, Activities list, Dashboard last activity) SHALL share one layout: sport icon and name, then time, distance and load (muted after a divider), then RPE as "n/10" and the feel face on one fixed line, each value only when present; in the active week of the Planner load SHALL instead open the second line, before RPE and feel, and a small profile of the activity (activity-segments / Activity profile). A week tile SHALL link to the activity's detail.

#### Scenario: Tile of a run
- **WHEN** a day of the active week has a run of 3720 s, 12.1 km, load 64, RPE 7 and feel 4
- **THEN** its tile shows 62 min and 12.1 km on one line and 64, 7/10 and the feel 4 face on the next, and opens the run's detail

#### Scenario: Tile without feedback
- **WHEN** an indoor ride has no distance, RPE or feel
- **THEN** its tile shows moving time and, on the next line, load only

#### Scenario: Week tile profile
- **WHEN** a day of the active week has a ride with 10 device segments
- **THEN** its tile shows a small profile of 10 segments drawn like a planned workout's profile
