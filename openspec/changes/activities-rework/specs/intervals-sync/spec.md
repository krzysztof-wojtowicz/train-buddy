# Spec Delta

## ADDED Requirements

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
