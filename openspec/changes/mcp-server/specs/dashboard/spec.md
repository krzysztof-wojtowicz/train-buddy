# Spec Delta

## MODIFIED Requirements

### Requirement: Dashboard widget layout
From 768 px, below the tiles and fitness chart, the Dashboard SHALL show two equal columns: Recovery, Last activity and the week card on the left, the calendar on the right, and below them the Goals card over the full width. Below 768 px they SHALL stack as Recovery, Last activity, week card, calendar, Goals. It SHALL be usable from 360 px without horizontal scrolling.

#### Scenario: Desktop widget columns
- **WHEN** the Dashboard is opened at least 768 px wide
- **THEN** Recovery, Last activity and the week card share the left half and the calendar fills the right

#### Scenario: Goals below the columns
- **WHEN** the Dashboard is opened at least 768 px wide with three active goals
- **THEN** the Goals card spans both columns below them and shows its goals two in a row

#### Scenario: Phone viewport
- **WHEN** the Dashboard is opened 390 px wide
- **THEN** the form tiles share one row above the chart, the cards stack as Recovery, Last activity, week card, calendar, Goals, and nothing scrolls horizontally

#### Scenario: Desktop tile column
- **WHEN** the Dashboard is opened at least 768 px wide
- **THEN** the Fitness, Fatigue and Form tiles are stacked left of the fitness chart
