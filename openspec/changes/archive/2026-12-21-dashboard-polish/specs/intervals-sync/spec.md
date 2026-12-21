# Spec Delta

## ADDED Requirements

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
