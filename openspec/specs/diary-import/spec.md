# diary-import Specification

## Purpose

One-time import of past planned workouts, comments and feel from a file prepared from the user's old training diaries.

## Requirements

### Requirement: Import a diary file
A command on the server SHALL read a diary file with planned workouts, a comment and a feel (1-5) per past day and store them in one transaction. Workouts SHALL follow the rules of training-plan / Planned workout records, but for any date before today. A file that is unreadable, invalid or holds a date from today on SHALL be refused with nothing changed. The command SHALL make no network request.

#### Scenario: Past workout imported
- **WHEN** the file has for 2020-05-12 a `run` with a 15 min and a 35 min step
- **THEN** the week of 2020-05-11 shows it on that day, done by the run of that day

#### Scenario: Workout without an activity
- **WHEN** a workout of the file has no activity on its day
- **THEN** the week shows it as skipped

#### Scenario: Invalid file
- **WHEN** one workout of the file has an unknown sport or a step of length 0
- **THEN** the command fails, names the day and changes nothing

#### Scenario: Date not in the past
- **WHEN** the file has a workout for today
- **THEN** the command fails and changes nothing

### Requirement: Comments and feel of the diary
A workout's own comment SHALL become the comment of the activity that fulfils it. The comment and feel of a day SHALL go to the longest activity fulfilling a workout of the day, otherwise to the longest activity of the day, one outside the gym family first. Each SHALL be stored only when the activity has no such value from the user or the source.

#### Scenario: Comment and feel of a day
- **WHEN** a day has the comment "Legs fresh" and feel 4, a planned run fulfilled by a 50 min run, and a 20 min yoga session
- **THEN** the run has that comment and feel, and the yoga session has neither

#### Scenario: Comments of two sessions
- **WHEN** a day has two workouts with a comment each, fulfilled by two runs
- **THEN** each run has the comment of its workout

#### Scenario: Existing values kept
- **WHEN** the activity already has a comment from the user and a feel from intervals.icu
- **THEN** both stay as they were

#### Scenario: Day without a plan
- **WHEN** a day has a comment, no workout and one ride
- **THEN** the ride has the comment

### Requirement: Comment without an activity
On a day without an activity a comment SHALL be added to the note of its workout, for the comment of a day the first one. A comment of a day with neither SHALL be left out and counted.

#### Scenario: Reason for a skipped workout
- **WHEN** a day has a planned run without an activity and the comment "Too tired after school"
- **THEN** the workout's note ends with that text

#### Scenario: Nothing to attach to
- **WHEN** a day has only a comment
- **THEN** nothing is stored for it and the summary counts it

### Requirement: Sessions of a day in order
When a day of the file has several workouts of one sport family and exactly as many activities of that family of at least 5 min, the import SHALL set each workout for the activity at its position by start time, as in training-plan / Workout chosen for an activity. It SHALL NOT change a choice the user made.

#### Scenario: Two races on a day
- **WHEN** a day has the workouts "Sprint" and "Relay" without steps, and runs of 20 min at 10:00 and 50 min at 18:00
- **THEN** the morning run fulfils "Sprint" and the evening run "Relay"

#### Scenario: Different counts
- **WHEN** the same day has three runs
- **THEN** no choice is set and automatic matching decides

### Requirement: Sport of past activities
The file MAY name a sport for activities by ID, for sessions the watch recorded as another sport. The import SHALL set it as the user's choice of sport, only where the user has chosen none, and pass over activities that are not there. An unknown sport SHALL refuse the file with nothing changed.

#### Scenario: Forest run with a map
- **WHEN** the file names `orienteering` for an activity recorded as a run and for one the user has set to trail run
- **THEN** the first is orienteering and the second is still a trail run

#### Scenario: Unknown sport
- **WHEN** the file names a sport that does not exist
- **THEN** the command fails and changes nothing

### Requirement: Livelox links of past activities
The file MAY hold a Livelox link for activities by ID. The import SHALL store it where the activity has none, pass over activities that are not there, and refuse the file when an address is not a Livelox link (activity-log / Livelox link of an activity).

#### Scenario: Link of a race
- **WHEN** the file has links for two activities, one of which has a link of the user
- **THEN** the first has the link of the file and the second keeps its own

#### Scenario: Another address
- **WHEN** the file has an address on another site
- **THEN** the command fails and changes nothing

### Requirement: Import can be repeated
A second import of the same file SHALL change nothing. A workout SHALL be added only when its day has none with the same sport and name.

#### Scenario: Second run
- **WHEN** the same file is imported twice
- **THEN** there is one workout of each, comments and notes are unchanged, and the second summary reports nothing added

### Requirement: Diary import summary
The command SHALL print how many workouts it added, how many of them have an activity, how many comments and feel values it stored, how many comments went into workout notes, how many were left out and how many activities got another sport or a Livelox link. It SHALL NOT print text of the diary.

#### Scenario: Summary
- **WHEN** an import succeeds
- **THEN** the output holds these counts and no comment or workout name
