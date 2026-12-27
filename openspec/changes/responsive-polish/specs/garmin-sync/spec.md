# Spec Delta

## MODIFIED Requirements

### Requirement: Garmin status in Settings
The Sync card SHALL show Garmin in one line named "Garmin", beside the one of intervals.icu and in the same form: not configured with the name of the setting, the last successful read, or the last error.

#### Scenario: Connected
- **WHEN** the last Garmin read succeeded at 07:10
- **THEN** the line shows Garmin with 07:10

#### Scenario: Not configured
- **WHEN** no Garmin key is set
- **THEN** the line says "Not configured" and names `TB_GARMIN_API_KEY`
