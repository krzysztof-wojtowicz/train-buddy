# daily-briefing Specification

## Purpose

The Today screen: everything needed in the morning on one page, namely readiness, the planned training, the check-in and the weather.

## Requirements

### Requirement: Today screen
`/today` SHALL show the date, readiness with its parts, the workouts planned for today, the weather and the check-in, in this order in one column on a phone. Each part SHALL load and fail on its own.

#### Scenario: Open Today
- **WHEN** the user opens `/today` with a planned run
- **THEN** readiness, the run, the check-in and the weather are shown

#### Scenario: One part fails
- **WHEN** the weather cannot be loaded
- **THEN** it says "Weather unavailable" and the other parts work

#### Scenario: Phone
- **WHEN** the screen is opened 360 px wide
- **THEN** nothing scrolls horizontally

### Requirement: Today's workouts
The Today screen SHALL show every workout of today with sport, name, duration, load, profile and status, and open the Planner at the current week when pressed.

#### Scenario: Two workouts
- **WHEN** a run and a strength session are planned for today
- **THEN** both are shown

#### Scenario: Already done
- **WHEN** today's run is done
- **THEN** it is shown as done

#### Scenario: Rest day
- **WHEN** nothing is planned for today
- **THEN** it says "Nothing planned" and shows the next planned workout with its date

### Requirement: Today's weather
With a place set, the Today screen SHALL show its forecast for today: condition with an icon of its own, lowest and highest temperature, chance of rain and strongest wind. The place SHALL be chosen by the user and never derived from activities.

#### Scenario: Forecast
- **WHEN** the place is Warszawa and the forecast is -2 to 3 degrees with 40% rain
- **THEN** the screen shows Warszawa, both temperatures and 40%

#### Scenario: No place
- **WHEN** no place is set
- **THEN** the block links to Settings and no weather request is made

#### Scenario: Weather icon
- **WHEN** the condition is "Partly cloudy"
- **THEN** a sun behind a cloud is shown next to the text, in the style of the app's other icons

#### Scenario: Unknown condition
- **WHEN** the service returns a condition the app has no icon for
- **THEN** the text is shown alone

### Requirement: Weather place
Settings SHALL offer a card to search a town by name, pick one of the matches and remove it. While a town is set the search SHALL NOT be shown. Only the picked town, with coordinates rounded to two decimals, SHALL be stored.

#### Scenario: Pick a town
- **WHEN** the user searches "Krak" and picks Kraków
- **THEN** the card shows Kraków and Today uses it

#### Scenario: Town set
- **WHEN** Kraków is set
- **THEN** the card shows no search field until the town is removed

#### Scenario: No match
- **WHEN** no town matches
- **THEN** the card says "No town found"
