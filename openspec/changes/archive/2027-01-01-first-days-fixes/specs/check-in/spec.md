# Spec Delta

## MODIFIED Requirements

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
