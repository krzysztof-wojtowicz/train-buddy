# Spec Delta

## MODIFIED Requirements

### Requirement: Settings screen shows sync
Settings SHALL show the sync status in a "Sync" card: a state with a colored dot, the last successful sync time, the backfill progress while it runs, the last error when newer than the last success, the stored counts, and one "Sync now" action. It SHALL name its sources, each with its own last read, and say which ones "Sync now" reads. When not configured it SHALL explain which settings to provide without asking for the key in the UI. The status SHALL refresh while the screen is open.

#### Scenario: Not configured
- **WHEN** the user opens Settings without credentials configured
- **THEN** the card shows "Not configured", names the settings to set, and "Sync now" is disabled

#### Scenario: Sync now from Settings
- **WHEN** the user presses "Sync now"
- **THEN** a sync is triggered and the status updates without a page reload

#### Scenario: Up to date
- **WHEN** the last sync succeeded at 12:04, no sync is running and the backfill is complete
- **THEN** the card shows "Up to date" with a success dot, "Last sync" 12:04 and the activity and wellness-day counts

#### Scenario: Sync running
- **WHEN** a sync is running
- **THEN** the card shows "Syncing" with an accent dot (states: "Up to date" success, "Syncing" accent, "Error" danger, "Not configured" muted) and "Sync now" is disabled

#### Scenario: Error after the last success
- **WHEN** the last error is newer than the last success
- **THEN** the card shows "Error" with a danger dot and the error text

#### Scenario: Backfill in progress
- **WHEN** the backfill is not complete
- **THEN** the card shows the oldest imported date and the number of pending activities

#### Scenario: Both sources
- **WHEN** intervals.icu and Garmin are configured
- **THEN** the card lists "intervals.icu" and "Garmin", each with its last read, and says that "Sync now" reads both

#### Scenario: Only intervals.icu
- **WHEN** no Garmin key is set
- **THEN** the card says that "Sync now" reads intervals.icu, and Garmin is listed as not configured
