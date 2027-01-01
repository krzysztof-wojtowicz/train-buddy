# check-in Specification

## Purpose

The athlete's short daily self-report of how the body and mind feel, kept as user data and used for readiness and planning.

## Requirements

### Requirement: Daily check-in record
The service SHALL store at most one check-in per date with energy, soreness, stress and mood from 1 to 5, each optional, whether alcohol was drunk the day before (none, some or a lot), optional, and a note of at most 500 characters. Saving SHALL replace the day. It is user data, never changed by sync.

#### Scenario: Save and read
- **WHEN** a client saves energy 4, soreness 2 and the note "Slept badly" for today
- **THEN** reading today returns those values, no stress and no mood

#### Scenario: Nothing saved
- **WHEN** a date has no check-in
- **THEN** reading it returns empty values, not an error

#### Scenario: Invalid answer
- **WHEN** a client saves energy 6 or a note of 501 characters
- **THEN** the service answers with a validation error and keeps the former check-in

#### Scenario: Alcohol of the day before
- **WHEN** a client saves "a lot" for 27 December and reads that day and the history
- **THEN** both return it, also when nothing else was answered

#### Scenario: Future date
- **WHEN** a client saves a check-in for a date a week ahead
- **THEN** the service answers with a validation error

### Requirement: Check-in form
The Today screen SHALL offer the four questions as five-step choices with both ends named, the question "Alcohol yesterday" with None, Some and A lot, and a note field. An answer SHALL be saved when picked, picking it again SHALL clear it, and the note SHALL be saved when the field is left.

#### Scenario: Answer a question
- **WHEN** the user picks 4 for energy
- **THEN** it is saved without a Save button and still picked after a reload

#### Scenario: Clear an answer
- **WHEN** the user picks the chosen 4 again
- **THEN** energy has no answer

#### Scenario: Alcohol yesterday
- **WHEN** the user picks "None"
- **THEN** it is saved as an answer, different from no answer

#### Scenario: Ends are named
- **WHEN** the form is shown
- **THEN** soreness runs from "None" to "Severe" and energy from "Empty" to "Full"

#### Scenario: Save fails
- **WHEN** saving an answer fails
- **THEN** the form says "Could not save" and shows the last saved answer

### Requirement: Check-in updates readiness
After a check-in is saved, the readiness shown on the same screen SHALL be updated without a reload.

#### Scenario: Report illness
- **WHEN** the user adds an illness event covering today and opens the Today screen again
- **THEN** the shown readiness is at most 24

#### Scenario: Answer changes the score
- **WHEN** the user picks the worst answers on a day with a readiness score
- **THEN** the shown readiness drops without a reload

### Requirement: Former illness reports are kept in the note
When the service is upgraded, a stored check-in with the former illness-or-injury flag SHALL have "Ill or injured" in its note, before the text already there, within 500 characters.

#### Scenario: Flag with a note
- **WHEN** a stored check-in has the flag and the note "Fever"
- **THEN** its note reads "Ill or injured. Fever"

### Requirement: Check-in history
The service SHALL return the stored check-ins of a range of days, oldest first, without entries for days that have none. A stored check-in with no answer and an empty note counts as none. A range over 366 days or ending before it starts SHALL be rejected with 422.

#### Scenario: Read a range
- **WHEN** check-ins exist for 20 and 22 December and a client reads 19 to 23 December
- **THEN** it gets those two, with answers and notes, 20 December first

#### Scenario: Cleared check-in
- **WHEN** every answer and the note of a day's check-in are cleared and a client reads that day's range
- **THEN** it gets no entry for that day

#### Scenario: Range too long
- **WHEN** a client reads 400 days
- **THEN** the service answers with a validation error
