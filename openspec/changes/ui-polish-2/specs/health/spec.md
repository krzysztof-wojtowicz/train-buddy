## MODIFIED Requirements

### Requirement: Smooth range change on Health
After the first load, changing the Health range SHALL keep every card showing its current content until the new data arrives, then animate every chart (HRV, Resting HR, Sleep, Steps, Floors) and headline value to the new data in under 400 ms, as "Data changes animate in place" describes, with x and y axes moving together and no jump when the animation ends. Under reduced motion the update SHALL be immediate.

#### Scenario: No flash on range change
- **WHEN** Health shows 30 days and the user picks 1 year
- **THEN** the cards keep their 30-day content, without placeholders, until the 1-year data arrives

#### Scenario: Charts zoom out
- **WHEN** the 1-year data has arrived after a switch from 30 days
- **THEN** each chart animates out to the last year

#### Scenario: Bar charts animate
- **WHEN** the 1-year data has arrived after a switch from 30 days
- **THEN** the Sleep, Steps and Floors charts animate their x and y scales together and do not change scale again after the animation

#### Scenario: Reduced motion on Health
- **WHEN** the user prefers reduced motion and picks another range
- **THEN** the charts show the new range without animation
