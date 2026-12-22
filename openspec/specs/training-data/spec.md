# training-data Specification

## Purpose

Holds the source-independent training record that every feature reads: activities with their summary values, their recorded streams and daily wellness, each traceable to the raw source data it was built from.

## Requirements

### Requirement: Activity records
The system SHALL store each imported activity once, keyed by its source and source ID, with its start time in UTC and its local UTC offset, name, resolved sport, original external type, and the summary values the source provides, all in SI units.

#### Scenario: Activity stored with summary values
- **WHEN** an activity with a distance of 42.2 km and a moving time of 3 h 30 min is imported
- **THEN** it is stored with a distance of 42200 m, a moving time of 12600 s, its UTC start time and its local offset

#### Scenario: Activity imported twice
- **WHEN** the same source activity is imported again
- **THEN** there is still exactly one stored activity for it, with the newer content

### Requirement: Sport resolved through the mapping
Every stored activity SHALL reference exactly one catalog sport. It is the sport of the activity's per-activity override when the user set one, and otherwise the sport resolved from its external type through the sport mapping. Changing a mapping SHALL change the sport of already stored activities of that type that have no override.

#### Scenario: Unknown type on import
- **WHEN** an activity with an external type that has no mapping is imported
- **THEN** it is stored with the sport `other` and the type is recorded as unmapped

#### Scenario: Mapping change applies to stored activities
- **WHEN** the user maps an external type to a different sport
- **THEN** stored activities of that type without an override report the new sport

#### Scenario: Override takes precedence over the mapping
- **WHEN** a `Run` activity has its sport overridden to `orienteering` and the user then maps `Run` to `trail_run`
- **THEN** that activity still reports `orienteering`, while other `Run` activities report `trail_run`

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

### Requirement: Daily wellness
The system SHALL store one wellness record per calendar day with the values the source provides, such as resting heart rate, HRV, sleep duration and score, weight, and the source's fitness and fatigue values.

#### Scenario: Wellness day stored
- **WHEN** wellness for 2026-12-03 with a resting heart rate of 48 bpm and 7 h of sleep is imported
- **THEN** the record for 2026-12-03 holds a resting heart rate of 48 and a sleep duration of 25200 s

#### Scenario: Wellness day updated later
- **WHEN** wellness for a day that is already stored is imported again with additional values
- **THEN** the record for that day holds the newer values and there is still one record for the day

### Requirement: Raw source kept for every record
For every stored activity and wellness day the system SHALL keep the verbatim source payload, and for activities also the original recording file and the streams payload when the source provides them, so normalized records can be rebuilt without contacting the source.

#### Scenario: Original file kept
- **WHEN** an activity whose original FIT file is available is imported
- **THEN** the original file is stored in the raw data area under the activity's date

#### Scenario: Rebuild from raw
- **WHEN** the normalized activity, stream and wellness records are deleted and rebuilt from the stored raw data
- **THEN** the rebuilt records equal the ones produced by the import

### Requirement: Sport override survives source updates
A per-activity sport override SHALL be kept when its activity is imported again, edited at the source (including a type change), or rebuilt from raw data. It SHALL be removed only when its activity is removed or the user clears it.

#### Scenario: Type changed at the source
- **WHEN** an activity overridden to `orienteering` changes its type from `Run` to `TrailRun` in intervals.icu and the next poll replaces it
- **THEN** the activity still reports `orienteering` and its stored external type is `TrailRun`

#### Scenario: Rebuild keeps override
- **WHEN** normalized records are rebuilt from raw data
- **THEN** every sport override is unchanged

### Requirement: Source subjective values
The system SHALL store, as part of the normalized activity, the perceived exertion and feel values the source provides for it, on the scales used by activity feedback, so they can serve as starting values. They are replaced whenever the activity is imported again.

#### Scenario: Source RPE and feel stored
- **WHEN** an activity is imported with an intervals.icu RPE of 6 and a feel value
- **THEN** the stored activity holds the source RPE 6 and the source feel converted to the feedback scale

#### Scenario: Source values absent
- **WHEN** an activity is imported without RPE or feel
- **THEN** the stored activity holds no source RPE and no source feel

### Requirement: Source training load
The system SHALL store, as part of the normalized activity, the training load intervals.icu calculated for it and which of its power, pace or heart-rate loads that value came from. They are replaced whenever the activity is imported again and SHALL also be filled for activities stored before this requirement existed.

#### Scenario: Source load stored
- **WHEN** an activity is imported with an intervals.icu training load of 22 and a power load of 22
- **THEN** the stored activity holds source load 22 from power

#### Scenario: Source load absent
- **WHEN** an activity is imported without a training load
- **THEN** the stored activity holds no source load

#### Scenario: Existing activities filled on upgrade
- **WHEN** the service is upgraded on a database with activities imported before this change
- **THEN** each of them holds the source load found in its stored raw payload, without contacting the source

### Requirement: Recovery summary API
The service SHALL return, for the client's current date, a recovery summary from the stored wellness: the HRV 7-day average and its 60-day baseline (mean and standard deviation), the resting heart rate 7-day average and its 60-day mean, and the newest sleep of the current date or the day before (duration and score). The windows SHALL end on the current date. An average SHALL be null with fewer than 3 values in 7 days, and a baseline with fewer than 14 values in 60 days.

#### Scenario: Full summary
- **WHEN** every day of the last 60 days has HRV, resting heart rate and sleep values
- **THEN** the summary holds both 7-day averages, both baselines and today's sleep duration and score

#### Scenario: Too little data
- **WHEN** only 2 of the last 7 days have an HRV value
- **THEN** the HRV 7-day average is null

#### Scenario: Sleep from yesterday
- **WHEN** today has no sleep value and yesterday has 7 h 10 min with score 81
- **THEN** the summary's sleep is 25800 s with score 81 for yesterday's date

#### Scenario: No recent sleep
- **WHEN** neither today nor yesterday has a sleep value
- **THEN** the summary's sleep is null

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
