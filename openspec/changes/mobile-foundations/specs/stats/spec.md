# Spec Delta

## ADDED Requirements

### Requirement: Volume under a finger
Dragging a finger sideways over the volume chart SHALL show the details of the bar under it, as hovering does, without opening anything.

#### Scenario: Drag over the bars
- **WHEN** the user drags a finger from the bar of 7 December to the bar of 14 December
- **THEN** the summary strip changes to "14 Dec" with that week's values

### Requirement: Heatmap on a touch screen
On a touch screen a sideways drag anywhere on the heatmap SHALL scroll it and SHALL NOT pick a day.

#### Scenario: Scroll with a finger
- **WHEN** the user drags a finger sideways over the squares of the heatmap
- **THEN** it scrolls to other weeks and the totals stay shown
