# Spec Delta

## MODIFIED Requirements

### Requirement: Finished goals
Achieved and dropped goals SHALL be hidden behind a button as wide as the card, in the style of "Load earlier weeks" in the Planner, that names their number and reads "Show finished" or, while they are shown, "Hide finished", and SHALL be told apart by a text label as well as color.

#### Scenario: Show finished goals
- **WHEN** two goals are achieved and one dropped and the user presses "Show finished (3)"
- **THEN** the three are listed below the active ones, labelled "Achieved" or "Dropped"

#### Scenario: Hide finished goals
- **WHEN** three finished goals are shown
- **THEN** the button reads "Hide finished (3)", and pressing it hides them
