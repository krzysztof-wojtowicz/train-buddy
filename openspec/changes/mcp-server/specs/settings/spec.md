# Spec Delta

## MODIFIED Requirements

### Requirement: Settings layout
Settings SHALL show its sections as shared cards under the "Settings" title: Sync, Athlete notes and Thresholds. On a viewport at least 768 px wide the cards SHALL sit in two columns, Sync above Athlete notes on the left and Thresholds on the right, below that in one.

#### Scenario: Desktop columns
- **WHEN** Settings is opened on a 1280 px viewport
- **THEN** the Sync and Thresholds cards are side by side and Athlete notes is directly below Sync

#### Scenario: Phone column
- **WHEN** Settings is opened on a 390 px viewport
- **THEN** the cards are stacked as Sync, Athlete notes, Thresholds, without horizontal scrolling
