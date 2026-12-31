# intervals-sync Specification

## Purpose

Keeps local data in step with intervals.icu, the main data source: local credentials, recent data first, full backfill, polling, and visible status.

## Requirements

### Requirement: Credentials from local configuration
The service SHALL read the intervals.icu athlete ID and API key from runtime configuration only. When either is missing, sync SHALL be disabled and the rest of the service SHALL keep working.

#### Scenario: Credentials missing
- **WHEN** the service starts without an athlete ID or API key
- **THEN** it starts normally, makes no intervals.icu requests and reports sync as not configured

#### Scenario: Credentials configured
- **WHEN** the service starts with both configured
- **THEN** sync is enabled and the first sync starts without user action

### Requirement: API key is never exposed
The API key SHALL NOT be stored in the database, returned by any endpoint, shown in the UI or written to logs, error logs of failed requests included.

#### Scenario: Status does not reveal the key
- **WHEN** a client reads the sync status
- **THEN** it says whether credentials are configured and contains no part of the key

#### Scenario: Failed request is logged without the key
- **WHEN** a failed intervals.icu request is logged
- **THEN** the entry contains no part of the key or the authorization header

### Requirement: Initial sync of recent data
The first sync SHALL import activities (with original file and streams) and wellness of the last 90 days before older history.

#### Scenario: First sync imports the last 90 days
- **WHEN** the first sync runs on an account with activities from the last 90 days and older
- **THEN** all activities and wellness of the last 90 days are stored with details, and older activities are not yet fetched in detail

#### Scenario: Initial sync completion is recorded
- **WHEN** the initial sync finishes
- **THEN** the status reports it complete with its completion time

### Requirement: Full history backfill
After the initial sync the service SHALL import the remaining activities and wellness from newest to oldest until intervals.icu has nothing older, resuming where it stopped after a restart.

#### Scenario: Backfill proceeds newest to oldest
- **WHEN** backfill runs over history older than 90 days
- **THEN** older activities are fetched in detail in descending start-time order

#### Scenario: Backfill resumes after restart
- **WHEN** the service restarts during backfill
- **THEN** backfill continues from the oldest point imported without refetching completed activities

#### Scenario: Backfill completes
- **WHEN** every available activity and wellness day is imported
- **THEN** the status reports the backfill as complete

### Requirement: Periodic polling
While sync is enabled the service SHALL poll intervals.icu at a configurable interval (default 15 minutes) for new and changed activities and wellness of recent days, and SHALL also sync on manual trigger.

#### Scenario: New activity appears after a poll
- **WHEN** a new activity is added in intervals.icu and the next poll runs
- **THEN** it is stored with its details

#### Scenario: Manual trigger
- **WHEN** the user triggers a sync while none is running
- **THEN** a sync starts immediately

#### Scenario: Trigger while a sync is running
- **WHEN** the user triggers a sync while one is running
- **THEN** no parallel sync starts and the request is acknowledged

### Requirement: Changes and deletions at the source
Each poll SHALL re-read the recent window, replace changed activities and wellness days as a whole, and remove activities deleted at the source.

#### Scenario: Activity edited at the source
- **WHEN** an imported activity is renamed or changes type in intervals.icu
- **THEN** after the next poll it has the new name and resolved sport

#### Scenario: Activity deleted at the source
- **WHEN** an imported activity in the recent window no longer exists in intervals.icu
- **THEN** after the next poll it is no longer listed

### Requirement: Polite and resilient requests
The service SHALL rate-limit its requests, back off and retry on rate-limit or server errors, and a failure on one activity SHALL NOT stop the rest of the sync.

#### Scenario: Rate limited
- **WHEN** intervals.icu answers with a rate-limit response
- **THEN** the service waits and the sync continues without losing data

#### Scenario: Invalid credentials
- **WHEN** intervals.icu rejects the credentials
- **THEN** the sync stops, the status reports an authentication error and no data changes

#### Scenario: One activity fails
- **WHEN** downloading one activity's details fails repeatedly
- **THEN** it is marked as failed and the others are still imported

### Requirement: Sync status
The API SHALL expose the sync status: configured, running, initial sync and backfill progress, last successful sync time, last error, and counts of stored activities and wellness days.

#### Scenario: Status during backfill
- **WHEN** a client reads the status during backfill
- **THEN** it reports initial sync complete, backfill in progress with the oldest date imported, and the counts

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

### Requirement: Daily wellness history refresh
Once backfill is complete, the service SHALL re-read the wellness of the whole imported history (today back to the oldest imported activity or wellness day) at most once a day, replacing changed days as a whole, except that values imported from a Garmin export stay where the source has none. An interrupted refresh SHALL be retried on a later sync.

#### Scenario: Late wellness upload is picked up
- **WHEN** HRV and sleep for a day 200 days ago are added in intervals.icu and the next daily refresh runs
- **THEN** the stored day has the new HRV and sleep values

#### Scenario: At most once a day
- **WHEN** a sync runs within 24 hours of a completed refresh
- **THEN** it reads no wellness beyond the regular poll window

#### Scenario: Not before backfill
- **WHEN** a sync runs while backfill is in progress
- **THEN** no wellness history refresh is made

#### Scenario: Failed refresh is retried
- **WHEN** a refresh request fails
- **THEN** the refresh is not recorded as done and runs again on the next sync

#### Scenario: Imported value kept
- **WHEN** the refresh reads a day without steps for which steps were imported from a Garmin export
- **THEN** the stored day keeps the imported steps

### Requirement: Extended stream channels
Stream downloads SHALL also request grade, ground contact time and balance, vertical oscillation, vertical ratio and step length, and store whichever the source returns.

#### Scenario: Run streams with running dynamics
- **WHEN** the streams of a run with running dynamics are downloaded
- **THEN** the request asks for those channels and the stored streams contain them

#### Scenario: Channels the source lacks
- **WHEN** an indoor ride's streams come back without running dynamics
- **THEN** the returned channels are stored and no error is reported

### Requirement: Streams refreshed when channels are added
Activities whose streams were downloaded with an older channel set SHALL be re-downloaded once, newest first, after regular sync work and within the request limits, until all match the current set. A restart SHALL not repeat completed refreshes.

#### Scenario: History refreshed once
- **WHEN** the service starts with activities whose streams lack the new channels
- **THEN** they are downloaded again newest first, each only once

#### Scenario: Refresh resumes after restart
- **WHEN** the service restarts mid-refresh
- **THEN** it continues with the activities not yet refreshed

#### Scenario: Refresh keeps user data
- **WHEN** an activity with feedback, a sport override and the hidden flag is refreshed
- **THEN** its feedback, override and hidden flag are unchanged

### Requirement: Athlete sport settings
Each sync run SHALL read the athlete's sport settings (thresholds and zones per sport type) from intervals.icu and store them, replacing the stored copy. A failed read SHALL keep the stored copy and SHALL NOT fail the sync.

#### Scenario: Settings stored
- **WHEN** a sync runs and intervals.icu returns run settings with threshold pace 4:00/km
- **THEN** the stored settings hold that threshold pace for run types

#### Scenario: Settings read fails
- **WHEN** a sync runs and the settings request fails
- **THEN** the previous settings stay stored and the activities sync still completes
