# Spec Delta

## MODIFIED Requirements

### Requirement: Settings layout
Settings SHALL show its sections as shared cards under the "Settings" title: Sync, Athlete notes, Thresholds, Athlete, Weather, Notifications, Calendar and Claude. When the page content is at least 700 px wide they SHALL sit in rows: Sync beside Athlete notes, Thresholds across the full width, Athlete beside Weather, Notifications beside Calendar, both cards of a row equally wide and high, and Claude across the full width; below that in one column.

#### Scenario: Desktop columns
- **WHEN** Settings is opened on a 1280 px viewport
- **THEN** the Sync and Athlete notes cards are side by side with equal heights, and Thresholds is below them across both columns

#### Scenario: Phone column
- **WHEN** Settings is opened on a 390 px viewport
- **THEN** the cards are stacked as Sync, Athlete notes, Thresholds, Athlete, Weather, Notifications, Calendar, Claude, without horizontal scrolling

### Requirement: Connection cards
The Calendar and Claude cards SHALL share one layout: a sentence on what the card is for, the address or command in a copy field with its copy action inside, the further action, and the conditions as short muted lines below. Long addresses SHALL NOT widen the card.

#### Scenario: Same layout
- **WHEN** both cards are shown
- **THEN** their copy fields look the same and start with the same distance from the title

#### Scenario: Long command on a phone
- **WHEN** the Claude card is shown on a 402 px viewport
- **THEN** the whole command can be scrolled inside its field, without a visible scrollbar, and the page does not scroll horizontally
