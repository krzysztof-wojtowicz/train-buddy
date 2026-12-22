# intervals-sync Specification

## Purpose

Keeps the local training data in step with intervals.icu, the single integration layer: connecting with local credentials, importing recent data first, backfilling the full history and polling for changes, with visible status.

## Requirements

### Requirement: Credentials from local configuration
The service SHALL read the intervals.icu athlete ID and API key from its runtime configuration only. When either is missing, sync SHALL be disabled and the rest of the service SHALL keep working.

#### Scenario: Credentials missing
- **WHEN** the service starts without an intervals.icu athlete ID or API key configured
- **THEN** it starts normally, performs no intervals.icu requests and reports the sync as not configured

#### Scenario: Credentials configured
- **WHEN** the service starts with both an athlete ID and an API key configured
- **THEN** sync is enabled and the first sync starts without user action

### Requirement: API key is never exposed
The API key SHALL NOT be stored in the database, returned by any API endpoint, shown in the UI or written to logs, including error logs of failed requests.

#### Scenario: Status does not reveal the key
- **WHEN** a client reads the sync status
- **THEN** the response indicates whether credentials are configured but contains no part of the API key

#### Scenario: Failed request is logged without the key
- **WHEN** an intervals.icu request fails and the failure is logged
- **THEN** the log entry contains no part of the API key or the authorization header

### Requirement: Initial sync of recent data
On the first sync the service SHALL import the activities and wellness of the last 90 days, including each activity's original file and streams, before it starts importing older history.

#### Scenario: First sync imports the last 90 days
- **WHEN** the first sync runs against an account with activities from the last 90 days and older
- **THEN** all activities and wellness days from the last 90 days are stored with their details, and older activities are not yet fetched in detail

#### Scenario: Initial sync completion is recorded
- **WHEN** the initial sync finishes
- **THEN** the sync status reports the initial sync as complete with its completion time

### Requirement: Full history backfill
After the initial sync the service SHALL import the remaining history, activities and wellness, from newest to oldest until intervals.icu has no older data. Backfill SHALL resume where it stopped after a restart.

#### Scenario: Backfill proceeds newest to oldest
- **WHEN** backfill runs over an account with history older than 90 days
- **THEN** older activities are fetched in detail in descending start-time order

#### Scenario: Backfill resumes after restart
- **WHEN** the service restarts during backfill
- **THEN** backfill continues from the oldest point already imported and does not fetch completed activities again

#### Scenario: Backfill completes
- **WHEN** every activity and wellness day available in intervals.icu has been imported
- **THEN** the sync status reports the backfill as complete

### Requirement: Periodic polling
While sync is enabled the service SHALL poll intervals.icu at a configurable interval, 15 minutes by default, for new and changed activities and wellness of the recent days. A sync SHALL also run when the user triggers it manually.

#### Scenario: New activity appears after a poll
- **WHEN** a new activity is added in intervals.icu and the next poll runs
- **THEN** the activity is stored with its details

#### Scenario: Manual trigger
- **WHEN** the user triggers a sync manually while no sync is running
- **THEN** a sync starts immediately instead of waiting for the next interval

#### Scenario: Trigger while a sync is running
- **WHEN** the user triggers a sync while one is already running
- **THEN** no second, parallel sync starts and the request is acknowledged

### Requirement: Changes and deletions at the source
On each poll the service SHALL re-read the recent window. Activities or wellness days whose content changed at the source SHALL be replaced as a whole. Activities deleted at the source SHALL be removed locally.

#### Scenario: Activity edited at the source
- **WHEN** an already imported activity is renamed or its type changes in intervals.icu
- **THEN** after the next poll the stored activity reflects the new name and resolved sport

#### Scenario: Activity deleted at the source
- **WHEN** an imported activity in the recent window no longer exists in intervals.icu
- **THEN** after the next poll it is no longer listed locally

### Requirement: Polite and resilient requests
The service SHALL limit its request rate to intervals.icu, back off when the service answers with a rate-limit or server error, and retry later. A failure on one activity SHALL NOT stop the rest of the sync.

#### Scenario: Rate limited
- **WHEN** intervals.icu answers with a rate-limit response
- **THEN** the service waits before the next request and the sync continues afterwards without losing data

#### Scenario: Invalid credentials
- **WHEN** intervals.icu rejects the credentials
- **THEN** the sync stops, the status reports an authentication error and no data is changed

#### Scenario: One activity fails
- **WHEN** downloading the details of one activity fails repeatedly
- **THEN** that activity is marked as failed and the other activities are still imported

### Requirement: Sync status
The service SHALL expose the sync status through the API: whether sync is configured, whether a sync is running, initial sync and backfill progress, the last successful sync time, the last error, and the number of stored activities and wellness days.

#### Scenario: Status during backfill
- **WHEN** a client reads the sync status while backfill is running
- **THEN** it reports the initial sync as complete, the backfill as in progress with the oldest date imported so far, and the current counts

### Requirement: Settings screen shows sync
The Settings screen SHALL show the sync status in plain language and offer a single "Sync now" action. When sync is not configured it SHALL explain which settings to provide, without asking for the key in the UI.

#### Scenario: Not configured
- **WHEN** the user opens Settings while no credentials are configured
- **THEN** the screen states that sync is not configured and names the configuration settings to set

#### Scenario: Sync now from Settings
- **WHEN** the user presses "Sync now" on the Settings screen
- **THEN** a sync is triggered and the status shown updates without a page reload

### Requirement: Daily wellness history refresh
Once the backfill is complete, the service SHALL re-read the wellness of the whole imported history from intervals.icu at most once a day, from today back to the oldest imported activity or wellness day. Wellness days whose content changed at the source SHALL be replaced as a whole. A refresh interrupted by an error SHALL be retried on a later sync.

#### Scenario: Late wellness upload is picked up
- **WHEN** HRV and sleep for a day 200 days ago are added in intervals.icu after that day was imported, and the next daily refresh runs
- **THEN** the stored wellness day for that date has the new HRV and sleep values

#### Scenario: At most once a day
- **WHEN** a sync runs again within 24 hours of a completed wellness refresh
- **THEN** it does not re-read the wellness history beyond the regular poll window

#### Scenario: Not before backfill
- **WHEN** a sync runs while the history backfill is still in progress
- **THEN** no wellness history refresh is made

#### Scenario: Failed refresh is retried
- **WHEN** a wellness refresh request fails
- **THEN** the refresh is not recorded as done and runs again on the next sync

### Requirement: Extended stream channels
When downloading an activity's streams the service SHALL request, besides the existing channels, grade, ground contact time and balance, vertical oscillation, vertical ratio and step length, and SHALL store whichever of them the source returns.

#### Scenario: Run streams with running dynamics
- **WHEN** the streams of a run recorded with running dynamics are downloaded
- **THEN** the request asks for the running dynamics channels and the stored streams contain them

#### Scenario: Channels the source lacks
- **WHEN** the streams of an indoor ride are downloaded and the source returns no running dynamics
- **THEN** the stored streams hold the channels that were returned and no error is reported

### Requirement: Streams refreshed when channels are added
Activities whose streams were downloaded with an older channel set SHALL have their streams downloaded again once, newest first, after the regular sync work and within the request limits, until every stored activity's streams match the current channel set. A restart SHALL not repeat refreshes already done.

#### Scenario: History refreshed once
- **WHEN** the service starts with activities whose streams lack the new channels
- **THEN** their streams are downloaded again, newest first, and each activity is refreshed only once

#### Scenario: Refresh resumes after restart
- **WHEN** the service restarts while the refresh is running
- **THEN** it continues with the activities not yet refreshed

#### Scenario: Refresh keeps user data
- **WHEN** an activity with feedback, a sport override and the hidden flag gets its streams refreshed
- **THEN** its feedback, override and hidden flag are unchanged
