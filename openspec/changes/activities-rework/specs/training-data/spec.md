# Spec Delta

## MODIFIED Requirements

### Requirement: Activity streams
The system SHALL store the recorded time series of an activity (time, position, altitude, distance, heart rate, power, cadence, speed, grade, ground contact time and balance, vertical oscillation, vertical ratio and step length) as one record per activity, with only the channels the recording contains. A client SHALL be able to read all channels of one activity at once.

#### Scenario: Ride with power
- **WHEN** a ride recorded with GPS, heart rate and power is imported
- **THEN** its stored streams contain time, position, altitude, distance, heart rate, power and speed channels of equal length

#### Scenario: Indoor workout without GPS
- **WHEN** an indoor activity without a position track is imported
- **THEN** its stored streams contain no position channel and the activity is still stored

#### Scenario: Run with running dynamics
- **WHEN** a run recorded on a watch with running dynamics is imported
- **THEN** its stored streams also contain ground contact time, ground contact balance, vertical oscillation, vertical ratio and step length channels of the same length

## ADDED Requirements

### Requirement: Recording device
The system SHALL store, as part of the normalized activity, the name of the device that recorded it and a device kind: `zwift` for Zwift recordings, `bike_computer` for Garmin Edge units, `watch` for other Garmin devices, and `other` for anything else or an unknown device. The kind SHALL be derived only from the source payload.

#### Scenario: Watch
- **WHEN** an activity recorded by "Garmin Forerunner 965" is imported from Garmin Connect
- **THEN** the stored activity holds device "Garmin Forerunner 965" of kind `watch`

#### Scenario: Bike computer
- **WHEN** an activity recorded by "Garmin Edge 840" is imported
- **THEN** the stored activity holds kind `bike_computer`

#### Scenario: Zwift
- **WHEN** an activity whose source is Zwift is imported
- **THEN** the stored activity holds kind `zwift`

#### Scenario: Unknown device
- **WHEN** an activity without a device name from a source other than Garmin or Zwift is imported
- **THEN** the stored activity holds no device name and kind `other`

### Requirement: Laps from the original file
The system SHALL store the laps of an activity, read from its stored original FIT file, as normalized records rebuilt from raw data. Laps SHALL also be filled from the stored files of activities imported before this requirement existed, without contacting the source.

#### Scenario: Laps stored on import
- **WHEN** an activity whose FIT file holds three laps is imported
- **THEN** three laps are stored for it in recorded order

#### Scenario: Not a FIT file
- **WHEN** an activity whose original file is a GPX file is imported
- **THEN** no laps are stored for it and the activity is still stored

#### Scenario: Unreadable file
- **WHEN** an activity's stored FIT file cannot be decoded
- **THEN** no laps are stored for it, the problem is logged and the activity is still stored

#### Scenario: Existing activities filled on upgrade
- **WHEN** the service is upgraded on a database with activities whose FIT files are stored
- **THEN** each of them gets its laps from its stored file, without contacting the source

### Requirement: Track thumbnail kept as derived data
The system SHALL keep each activity's track thumbnail as derived data computed from its stored streams, so thumbnails can be deleted and fully recomputed, and SHALL compute it when streams are stored, when they are rebuilt and for activities stored before this requirement existed.

#### Scenario: Thumbnail after streams arrive
- **WHEN** the streams of a GPS run are stored
- **THEN** its track thumbnail is available in the activity list

#### Scenario: Thumbnails recomputed
- **WHEN** all thumbnails are deleted and recomputed from stored streams
- **THEN** every thumbnail equals the one computed when its streams were stored

### Requirement: Hidden flag is user data
Whether an activity is hidden SHALL be stored as user-entered data that import, poll and rebuild never change, and SHALL be removed only when its activity is removed.

#### Scenario: Rebuild keeps hidden
- **WHEN** normalized records are rebuilt from raw data
- **THEN** every hidden activity is still hidden

### Requirement: Name override is user data
A per-activity name override SHALL be stored as user-entered data that import, poll and rebuild never change. It SHALL be removed only when its activity is removed or the user clears it. The stored source name SHALL keep following the source.

#### Scenario: Renamed at the source keeps the override
- **WHEN** an activity the user renamed to "Tempo 3x10" is renamed to "Evening Run" in intervals.icu and the next poll replaces it
- **THEN** it still reports "Tempo 3x10", and after the user clears the override it reports "Evening Run"

#### Scenario: Rebuild keeps the name override
- **WHEN** normalized records are rebuilt from raw data
- **THEN** every name override is unchanged
