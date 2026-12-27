# Spec Delta

## ADDED Requirements

### Requirement: Training heatmap
Stats SHALL show a Training days card with one square per day of the current week and the 52 weeks before it, whatever range is chosen: a column per week, oldest left, and a row per weekday from Monday. A square SHALL be colored by the total moving time of its day in five steps: none, up to 45 min, up to 90 min, up to 150 min and more. Month labels, weekday labels and a "Less" to "More" key SHALL be shown.

#### Scenario: Square strength
- **WHEN** days have 0, 30, 90, 91 and 200 minutes of moving time
- **THEN** their squares have steps 0, 1, 2, 3 and 4, each stronger than the one before

#### Scenario: Independent of the range
- **WHEN** the user picks 90 days
- **THEN** the heatmap still shows 53 weeks and is not loaded again

#### Scenario: Current week
- **WHEN** today is Wednesday
- **THEN** the last column has squares for Monday to Wednesday only

#### Scenario: Several activities on a day
- **WHEN** a day has a run of 40 min and a ride of 60 min
- **THEN** its square counts 100 min

### Requirement: Heatmap details and links
The Training days card SHALL show the number of active days and the total time of the shown weeks. Hovering a square SHALL show its date and time in place of these totals. Pressing a week SHALL open the Planner at that week; each week SHALL be one link with an accessible name of its start date and total time.

#### Scenario: Hover a day
- **WHEN** the user hovers 16 December with 1 h 20 min
- **THEN** the card shows "Wed 16 Dec" and "1 h 20 min"

#### Scenario: Open a week from the heatmap
- **WHEN** the user presses a square of the week of 14 December
- **THEN** the Planner opens at `/planner?week=2026-12-14`

### Requirement: Heatmap on narrow screens
Where the 53 weeks do not fit, the heatmap SHALL scroll inside its card, starting at the current week, without widening the page. A failed request SHALL show "Could not load training days" in the card and leave the other sections working.

#### Scenario: Phone heatmap
- **WHEN** Stats is opened on a 390 px viewport
- **THEN** the newest weeks are visible, older ones are reached by scrolling the card, and the page does not scroll horizontally

#### Scenario: Heatmap unavailable
- **WHEN** the daily series request fails
- **THEN** the card shows "Could not load training days" and the other sections show their data

### Requirement: Equal zone cells
All zone cells of the Weekly table SHALL have one width, at least that of "0:00:00" with its padding, so no value extends past its tinted cell. The Week, Units and Plan columns SHALL only be as wide as their content needs. From a 1280 px viewport the table SHALL fit without horizontal scrolling.

#### Scenario: Same badge size
- **WHEN** the table is shown on a 1280 px viewport
- **THEN** the tinted cells Z1 to Z7 have the same width and height

#### Scenario: Longest time fits
- **WHEN** a week has 12 h 34 min 56 s in zone 2
- **THEN** "12:34:56" is inside its tinted cell

#### Scenario: Table fits
- **WHEN** Stats is opened on a 1280 px viewport
- **THEN** the weekly table does not scroll horizontally

### Requirement: Smooth range change of the Stats sections
After the first load, changing the Stats range SHALL keep every range section showing its current content until the new data arrives, then animate each of them to the new data in under 400 ms, as "Data changes animate in place" describes: weekly volume bars zoom along the x axis like the Dashboard and Health charts, and sport split segments and weekly table values tween. No section SHALL jump when its animation ends. Under reduced motion the update SHALL be immediate.

#### Scenario: No flash on range change
- **WHEN** Stats shows 30 days and the user picks 1 year
- **THEN** the sections keep their 30-day content, without placeholders, until the 1-year data arrives and then show it

#### Scenario: Charts animate
- **WHEN** the 1-year data has arrived after a switch from 30 days
- **THEN** the weekly volume bars animate to the new range

#### Scenario: Every section animates
- **WHEN** the 1-year data has arrived after a switch from 30 days
- **THEN** the sport split bar segments and the weekly table values also move to their new values over the animation instead of switching at once

#### Scenario: Reduced motion on Stats
- **WHEN** the user prefers reduced motion and picks another range
- **THEN** the sections show the new range without animation

## MODIFIED Requirements

### Requirement: Stats screen range
The Stats screen SHALL load for a page-wide range chosen in the header: 30 days (default), 90 days, 1 year, or a custom range from a date range picker, ending today for the presets. Every section but the training heatmap SHALL cover the weeks overlapping the range. Changing the range SHALL reload those sections.

#### Scenario: Default range
- **WHEN** Stats is opened on 2026-12-23
- **THEN** the sections cover the weeks overlapping 2026-11-24 to 2026-12-23

#### Scenario: Pick 90 days
- **WHEN** the user picks 90 days on 2026-12-23
- **THEN** all sections reload for the weeks overlapping 2026-09-25 to 2026-12-23

#### Scenario: Pick one year
- **WHEN** the user picks 1 year
- **THEN** all sections reload for the weeks overlapping the last 365 days

#### Scenario: Custom range
- **WHEN** the user picks 2026-06-01 to 2026-08-31 in the range picker
- **THEN** all sections cover the weeks overlapping that range

### Requirement: Weekly table
A Weekly table SHALL list the weeks newest first with week number, start date, sessions (column "Units"), average feel, planned workouts done ("4/5", without a percentage), and always the zone columns Z1 to Z7. A group toggle (All, All run, All ride, the other groups with time in the range, Other last) SHALL choose the group whose time (the only time column), share, distance, ascent and zone times are shown, on the phone layout too. Pressing a row SHALL open the Planner at that week.

#### Scenario: Pick a group
- **WHEN** the user picks "All run"
- **THEN** the group columns show each week's running time, share, distance, ascent and zone times

#### Scenario: Group order
- **WHEN** the range has time in Other, Padel, All ride and All run, Other having the most
- **THEN** the toggle reads All, All run, All ride, Padel, Other

#### Scenario: Open the week in the Planner
- **WHEN** the user presses the row of the week of 2026-12-14
- **THEN** the Planner opens at `/planner?week=2026-12-14`

#### Scenario: Compliance colors
- **WHEN** weeks have 19 of 20, 4 of 5 and 1 of 2 planned workouts done
- **THEN** their plan values "19/20", "4/5" and "1/2" are in the success, warning and danger color respectively, and a week without plan shows a dash

#### Scenario: Always seven zones
- **WHEN** the picked group has time only in zones 1 and 2
- **THEN** the table still has the columns Z1 to Z7

#### Scenario: Phone time of the picked group
- **WHEN** the table is shown on a 390 px viewport with "All run" picked for a week with 1 h of running and 2 h in total
- **THEN** the row's Time shows 1:00

#### Scenario: One time column
- **WHEN** the group is All
- **THEN** the table has one Time column, with the total time of each week

### Requirement: Stats loading and empty states
The Stats sections SHALL show skeleton placeholders until their data first arrives; later range changes keep the shown content while loading. A range without activities SHALL show "No training in this range" instead of the range sections, with the range control and the training heatmap still shown.

#### Scenario: Loading
- **WHEN** Stats is opened and the requests have not resolved
- **THEN** each section shows placeholders in its shape

#### Scenario: Empty range
- **WHEN** the chosen range holds no activities
- **THEN** "No training in this range" is shown and the range can be changed

## REMOVED Requirements

### Requirement: Threshold history API
**Reason**: Its only user, the threshold cards, is removed.
**Migration**: None; the current thresholds stay on Settings.

### Requirement: Threshold cards
**Reason**: The trends gave little for the space they took; the training heatmap replaces them.
**Migration**: The current thresholds stay on Settings.

### Requirement: Smooth range change on Stats
**Reason**: The threshold charts it covered are removed.
**Migration**: See "Smooth range change of the Stats sections".
