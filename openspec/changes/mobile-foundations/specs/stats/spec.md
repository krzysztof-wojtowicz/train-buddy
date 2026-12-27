# Spec Delta

## ADDED Requirements

### Requirement: Volume and heatmap under a finger
Dragging a finger sideways over the volume chart or the heatmap SHALL show the details of the bar or square under it, as hovering does, without opening anything.

#### Scenario: Drag over the bars
- **WHEN** the user drags a finger from the bar of 7 December to the bar of 14 December
- **THEN** the summary strip changes to "14 Dec" with that week's values

#### Scenario: Drag over the heatmap
- **WHEN** the user drags a finger over several days of the heatmap
- **THEN** the shown date and time follow the finger and no other page opens
