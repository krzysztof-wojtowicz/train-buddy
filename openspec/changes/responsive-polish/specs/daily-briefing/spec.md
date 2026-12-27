# Spec Delta

## MODIFIED Requirements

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
