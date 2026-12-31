# training-data Specification

## Purpose

The source-independent training record every feature reads: activities with summaries, streams and laps, and daily wellness, each rebuildable from the raw source data.

## Requirements

### Requirement: Activity records
The system SHALL store each imported activity once, keyed by source and source ID, with UTC start time, local UTC offset, name, resolved sport, original external type and the source's summary values in SI units.

#### Scenario: Activity stored with summary values
- **WHEN** an activity of 42.2 km and 3 h 30 min moving time is imported
- **THEN** it is stored with 42200 m, 12600 s, its UTC start time and local offset

#### Scenario: Activity imported twice
- **WHEN** the same source activity is imported again
- **THEN** exactly one stored activity exists for it, with the newer content

### Requirement: Sport resolved through the mapping
Every stored activity SHALL reference exactly one catalog sport: its per-activity override when set, else the sport its external type maps to. A mapping change SHALL apply to stored activities of that type without an override.

#### Scenario: Unknown type on import
- **WHEN** an activity with an unmapped external type is imported
- **THEN** it is stored with sport `other` and the type is recorded as unmapped

#### Scenario: Mapping change applies to stored activities
- **WHEN** the user maps an external type to another sport
- **THEN** stored activities of that type without an override report the new sport

#### Scenario: Override takes precedence over the mapping
- **WHEN** a `Run` activity is overridden to `orienteering` and the user then maps `Run` to `trail_run`
- **THEN** it still reports `orienteering`, while other `Run` activities report `trail_run`

### Requirement: Activity streams
The system SHALL store an activity's recorded time series (time, position, altitude, distance, heart rate, power, cadence, speed, grade, ground contact time and balance, vertical oscillation, vertical ratio, step length) as one record per activity with only the recorded channels, readable all at once.

#### Scenario: Ride with power
- **WHEN** a ride recorded with GPS, heart rate and power is imported
- **THEN** its streams contain time, position, altitude, distance, heart rate, power and speed of equal length

#### Scenario: Indoor workout without GPS
- **WHEN** an indoor activity without a position track is imported
- **THEN** its streams have no position channel and the activity is still stored

#### Scenario: Run with running dynamics
- **WHEN** a run recorded with running dynamics is imported
- **THEN** its streams also contain ground contact time, ground contact balance, vertical oscillation, vertical ratio and step length of the same length

### Requirement: Daily wellness
The system SHALL store one wellness record per calendar day with the source's values, such as resting heart rate, HRV, sleep duration and score, weight, and the source's fitness and fatigue.

#### Scenario: Wellness day stored
- **WHEN** wellness for 2026-12-03 with resting HR 48 bpm and 7 h sleep is imported
- **THEN** the record for 2026-12-03 holds resting HR 48 and sleep 25200 s

#### Scenario: Wellness day updated later
- **WHEN** an already stored day is imported again with more values
- **THEN** its single record holds the newer values

### Requirement: Raw source kept for every record
For every activity and wellness day the system SHALL keep the verbatim source payload, and for activities also the original recording file and streams payload when available, so normalized records can be rebuilt offline.

#### Scenario: Original file kept
- **WHEN** an activity with an original FIT file is imported
- **THEN** the file is stored in the raw area under the activity's date

#### Scenario: Rebuild from raw
- **WHEN** normalized activity, stream and wellness records are deleted and rebuilt from raw
- **THEN** they equal the ones produced by the import

### Requirement: Sport override survives source updates
A per-activity sport override SHALL survive re-import, source edits (type change included) and rebuilds, and SHALL be removed only with its activity or when the user clears it.

#### Scenario: Type changed at the source
- **WHEN** an activity overridden to `orienteering` changes type from `Run` to `TrailRun` in intervals.icu and the next poll replaces it
- **THEN** it still reports `orienteering` and its stored external type is `TrailRun`

#### Scenario: Rebuild keeps override
- **WHEN** normalized records are rebuilt from raw data
- **THEN** every sport override is unchanged

### Requirement: Source subjective values
The normalized activity SHALL hold the source's RPE and feel, on the feedback scales, as starting values, replaced on every re-import.

#### Scenario: Source RPE and feel stored
- **WHEN** an activity is imported with intervals.icu RPE 6 and a feel value
- **THEN** it holds source RPE 6 and the source feel converted to the feedback scale

#### Scenario: Source values absent
- **WHEN** an activity is imported without RPE or feel
- **THEN** it holds no source RPE and no source feel

### Requirement: Source training load
The normalized activity SHALL hold the intervals.icu training load and which of its power, pace or heart-rate loads it came from, replaced on every re-import and also filled for activities stored earlier.

#### Scenario: Source load stored
- **WHEN** an activity is imported with training load 22 and power load 22
- **THEN** it holds source load 22 from power

#### Scenario: Source load absent
- **WHEN** an activity is imported without a training load
- **THEN** it holds no source load

#### Scenario: Existing activities filled on upgrade
- **WHEN** the service is upgraded on a database with earlier activities
- **THEN** each holds the source load from its stored raw payload, without contacting the source

### Requirement: Recovery summary API
The service SHALL return, for the client's current date, a recovery summary from wellness: for HRV and resting HR the newest value, the 7-day average and the 60-day baseline (mean, standard deviation); for sleep the newest duration and score and the 7-day average duration. Newest values SHALL be of the current date or the day before, and windows SHALL end on the current date. An average SHALL be null with fewer than 3 values in 7 days, a baseline with fewer than 14 in 60 days.

#### Scenario: Full summary
- **WHEN** every day of the last 60 has HRV, resting HR and sleep
- **THEN** the summary holds both averages, both baselines with their standard deviations and today's sleep duration and score

#### Scenario: Too little data
- **WHEN** only 2 of the last 7 days have HRV
- **THEN** the HRV 7-day average is null

#### Scenario: Sleep from yesterday
- **WHEN** today has no sleep and yesterday has 7 h 10 min with score 81
- **THEN** the sleep is 25800 s with score 81 for yesterday's date

#### Scenario: No recent sleep
- **WHEN** neither today nor yesterday has sleep
- **THEN** the sleep is null

#### Scenario: Last night
- **WHEN** today has HRV 55 and resting HR 50
- **THEN** the summary holds both next to the 7-day averages

#### Scenario: Few nights
- **WHEN** only 2 of the last 7 days have sleep
- **THEN** the average sleep duration is null

### Requirement: Recording device
The normalized activity SHALL hold the recording device name and a kind derived only from the source payload: `zwift` for Zwift, `bike_computer` for Garmin Edge, `watch` for other Garmin devices, `other` otherwise or when unknown. (The UI shows only the name.)

#### Scenario: Watch
- **WHEN** an activity recorded by "Garmin Forerunner 965" is imported from Garmin Connect
- **THEN** it holds device "Garmin Forerunner 965" of kind `watch`

#### Scenario: Bike computer
- **WHEN** an activity recorded by "Garmin Edge 840" is imported
- **THEN** it holds kind `bike_computer`

#### Scenario: Zwift
- **WHEN** an activity whose source is Zwift is imported
- **THEN** it holds kind `zwift`

#### Scenario: Unknown device
- **WHEN** an activity without device name from a source other than Garmin or Zwift is imported
- **THEN** it holds no device name and kind `other`

### Requirement: Laps from the original file
The system SHALL store an activity's laps, read from its stored FIT file, as normalized records rebuildable from raw, and fill them for earlier activities without contacting the source.

#### Scenario: Laps stored on import
- **WHEN** an activity whose FIT file holds three laps is imported
- **THEN** three laps are stored in recorded order

#### Scenario: Not a FIT file
- **WHEN** an activity whose original file is GPX is imported
- **THEN** no laps are stored and the activity is still stored

#### Scenario: Unreadable file
- **WHEN** an activity's FIT file cannot be decoded
- **THEN** no laps are stored, the problem is logged and the activity is still stored

#### Scenario: Existing activities filled on upgrade
- **WHEN** the service is upgraded on a database with stored FIT files
- **THEN** each activity gets its laps from its file, without contacting the source

### Requirement: Track thumbnail kept as derived data
The track thumbnail SHALL be derived data computed from stored streams, deletable and recomputable, and SHALL be computed when streams are stored or rebuilt and for earlier activities.

#### Scenario: Thumbnail after streams arrive
- **WHEN** the streams of a GPS run are stored
- **THEN** its thumbnail is available in the activity list

#### Scenario: Thumbnails recomputed
- **WHEN** all thumbnails are deleted and recomputed
- **THEN** each equals the one computed when its streams were stored

### Requirement: Hidden flag is user data
The hidden flag SHALL be user data that import, poll and rebuild never change, removed only with its activity.

#### Scenario: Rebuild keeps hidden
- **WHEN** normalized records are rebuilt from raw data
- **THEN** every hidden activity is still hidden

### Requirement: Name override is user data
A name override SHALL be user data that import, poll and rebuild never change, removed only with its activity or when the user clears it. The stored source name SHALL keep following the source.

#### Scenario: Renamed at the source keeps the override
- **WHEN** an activity renamed by the user to "Tempo 3x10" is renamed to "Evening Run" in intervals.icu and the next poll replaces it
- **THEN** it still reports "Tempo 3x10", and after the user clears the override "Evening Run"

#### Scenario: Rebuild keeps the name override
- **WHEN** normalized records are rebuilt from raw data
- **THEN** every name override is unchanged

### Requirement: HRV range
The recovery summary SHALL hold the normal HRV range with its source: the newest balanced range Garmin reported within the last 7 days, else the 60-day mean ± one standard deviation, else none.

#### Scenario: Garmin range preferred
- **WHEN** Garmin reports a balanced range of 48 to 62 ms and there are only 9 days with HRV
- **THEN** the range is 48 to 62 with source Garmin and the 60-day baseline is null

#### Scenario: Range from the baseline
- **WHEN** there is no Garmin range and the 60-day mean is 52 with SD 6
- **THEN** the range is 46 to 58

#### Scenario: No range
- **WHEN** there is neither a Garmin range nor a baseline
- **THEN** the range is null

### Requirement: Temporary source values are not measurements
A resting heart rate or weight that intervals.icu marks as temporary SHALL count as not reported everywhere in the app. The source payload SHALL be kept unchanged. Records stored before SHALL be corrected when the service starts with this version.

#### Scenario: Temporary resting heart rate
- **WHEN** a day arrives with resting heart rate 65 marked as temporary and 7 h sleep
- **THEN** its record has no resting heart rate and sleep 25200 s

#### Scenario: Temporary weight
- **WHEN** a day arrives with a weight marked as temporary
- **THEN** its record has no weight

#### Scenario: Measured value
- **WHEN** a day arrives with resting heart rate 57 not marked as temporary
- **THEN** its record has resting heart rate 57

#### Scenario: Stored placeholder corrected
- **WHEN** the service starts with a stored day whose payload marks resting heart rate 58 as temporary
- **THEN** that day has no resting heart rate, and its steps and floors are unchanged
