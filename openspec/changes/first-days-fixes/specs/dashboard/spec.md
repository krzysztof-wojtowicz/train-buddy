# Spec Delta

## MODIFIED Requirements

### Requirement: Fitness chart
The Dashboard SHALL chart daily CTL, ATL and TSB with daily load bars over 4 weeks (default), 3 months or 1 year ending today, followed by the projection, in one card with the form tiles above it (the form widget) and without a legend. The range toggle SHALL sit in the Dashboard header next to the title; below 768 px the title and "Today" share the first row and the toggle spans the page below them. Dates SHALL never show a time of day.

#### Scenario: Default range
- **WHEN** the user opens the Dashboard
- **THEN** the past part of the chart covers the last 4 weeks

#### Scenario: Change range
- **WHEN** the user picks 1 year
- **THEN** the chart shows the last year without a page reload

#### Scenario: Dates without time
- **WHEN** the user hovers a day at any range
- **THEN** the shown date and axis labels contain no time of day

#### Scenario: One widget without legend
- **WHEN** the Dashboard is opened
- **THEN** the three tiles and the chart are in one card and no legend is shown

#### Scenario: Toggle in the header
- **WHEN** the user opens the Dashboard
- **THEN** the range toggle is in the header with the "Dashboard" title, not in a card

#### Scenario: Header on a phone
- **WHEN** the Dashboard is opened on a 402 px viewport
- **THEN** "Today" is in the row of the title and the toggle is below them, as wide as the page
