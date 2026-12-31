# garmin-export Specification

## Purpose

One-time import of daily health history from the data export file that Garmin sends on request, for days the synced sources do not cover.

## Requirements

### Requirement: Import a Garmin data export
A command on the server SHALL read a Garmin data export ZIP and store per day the resting heart rate, overnight HRV, sleep score, steps, floors, running and cycling VO2 max and balanced HRV range it holds. A zero or absent value SHALL count as not reported. Sleep duration SHALL NOT be imported. The command SHALL make no network request.

#### Scenario: Day imported
- **WHEN** the export has for 2023-05-10 a resting heart rate of 47, 9812 steps, 30.48 m of floors climbed and a sleep score of 82, and the day has none of these
- **THEN** 2023-05-10 has resting heart rate 47, 9812 steps, 10 floors and sleep score 82

#### Scenario: Resting heart rate of the day
- **WHEN** a day of the export has the day's own resting heart rate 56 and the rolling one 64
- **THEN** 56 is imported

#### Scenario: Day unknown so far
- **WHEN** the export has a day without a stored wellness record
- **THEN** the day is added with the imported values

#### Scenario: Sleep duration left alone
- **WHEN** the export has a night whose sleep duration is not stored
- **THEN** the sleep duration stays empty

#### Scenario: Zero is not a value
- **WHEN** a day of the export has 0 steps and no resting heart rate
- **THEN** neither is stored

### Requirement: VO2 max from the export
Running VO2 max SHALL come from the export's general estimate and cycling VO2 max from its cycling estimate. When the export has several for a day the newest SHALL count, and a day with a daily estimate SHALL NOT take one from a single activity.

#### Scenario: Several estimates on a day
- **WHEN** a day has general daily estimates of 61, then 60
- **THEN** its running VO2 max is 60

#### Scenario: Only an activity estimate
- **WHEN** a day in 2020 has only the estimate 55 of one run
- **THEN** its running VO2 max is 55

### Requirement: Imported values only fill gaps
An imported value SHALL be used only where intervals.icu and Garmin's API give none. A value one of them gives later SHALL replace it. This SHALL hold for each value of a day on its own.

#### Scenario: Synced value kept
- **WHEN** intervals.icu has HRV 54 for a day and the export has 57 and a sleep score of 80
- **THEN** the day has HRV 54 and sleep score 80

#### Scenario: Placeholder replaced
- **WHEN** intervals.icu has the temporary resting heart rate 65 for a day and the export has 47
- **THEN** the day has 47

#### Scenario: Source catches up
- **WHEN** a day has an imported HRV of 57 and intervals.icu later reports 54
- **THEN** the day has 54

#### Scenario: Garmin range kept
- **WHEN** Garmin's API gave a VO2 max of 57.4 for a day and the export has 57
- **THEN** the day keeps 57.4

### Requirement: Imported values last
Imported values SHALL survive syncs, the daily wellness refresh and a rebuild of the records from their stored source.

#### Scenario: Daily refresh
- **WHEN** the refresh reads a day for which intervals.icu has only sleep
- **THEN** the day keeps its imported resting heart rate and steps

#### Scenario: Rebuild
- **WHEN** the wellness records are rebuilt from the stored source
- **THEN** they hold the same imported values as before

### Requirement: Import result and failures
The command SHALL print, per kind of value, how many days the export has and how many gaps were filled, and no health value or account identifier. An unreadable file or one without the expected data SHALL end it with an error and change nothing. Running it again SHALL change nothing more.

#### Scenario: Summary
- **WHEN** an export with 100 days of steps is imported and 12 of the days already have steps
- **THEN** the output says that steps have 100 days, 88 of them filled

#### Scenario: Wrong file
- **WHEN** the file is not a Garmin data export
- **THEN** the command fails with a message saying so and no record changes

#### Scenario: Damaged part
- **WHEN** one of the needed files inside the ZIP cannot be read
- **THEN** the command fails naming the kind of file and no record changes

#### Scenario: Second run
- **WHEN** the same export is imported again
- **THEN** it reports no filled gaps and the records are unchanged
