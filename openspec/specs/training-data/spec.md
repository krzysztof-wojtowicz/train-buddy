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
Every stored activity SHALL reference exactly one catalog sport, resolved from its external type through the sport mapping. Changing a mapping SHALL change the sport of already stored activities of that type.

#### Scenario: Unknown type on import
- **WHEN** an activity with an external type that has no mapping is imported
- **THEN** it is stored with the sport `other` and the type is recorded as unmapped

#### Scenario: Mapping change applies to stored activities
- **WHEN** the user maps an external type to a different sport
- **THEN** stored activities of that type report the new sport

### Requirement: Activity streams
The system SHALL store the recorded time series of an activity (time, position, altitude, distance, heart rate, power, cadence, speed) as one record per activity, with only the channels the recording contains. A client SHALL be able to read all channels of one activity at once.

#### Scenario: Ride with power
- **WHEN** a ride recorded with GPS, heart rate and power is imported
- **THEN** its stored streams contain time, position, altitude, distance, heart rate, power and speed channels of equal length

#### Scenario: Indoor workout without GPS
- **WHEN** an indoor activity without a position track is imported
- **THEN** its stored streams contain no position channel and the activity is still stored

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
