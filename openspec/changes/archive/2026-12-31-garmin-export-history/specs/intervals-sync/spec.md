# Spec Delta

## MODIFIED Requirements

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
