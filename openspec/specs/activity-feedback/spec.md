# activity-feedback Specification

## Purpose

Captures the athlete's subjective view of each activity (perceived exertion, feel and a comment) so later features such as session-RPE training load and planning can use it.

## Requirements

### Requirement: Feedback values
Each activity SHALL have at most one feedback record with an RPE (whole number 1-10), a feel (whole number 1-5, where 1 is very poor and 5 is very good) and a comment of at most 2000 characters. Every field is optional.

#### Scenario: Save full feedback
- **WHEN** a client saves feedback with RPE 7, feel 4 and the comment "Legs heavy after yesterday"
- **THEN** reading the activity returns RPE 7, feel 4 and that comment

#### Scenario: Save again replaces
- **WHEN** feedback is saved for an activity that already has feedback
- **THEN** the activity still has one feedback record, holding the newly saved values

#### Scenario: Out-of-range value rejected
- **WHEN** a client saves feedback with RPE 11 or feel 0
- **THEN** the service answers with a validation error and the stored feedback is unchanged

#### Scenario: Feedback for unknown activity
- **WHEN** a client saves feedback for an activity ID that is not stored
- **THEN** the service answers 404 with a JSON error

### Requirement: Source values as starting values
When the user has not entered an RPE or feel for an activity, the service SHALL report the value intervals.icu holds for that activity, converted to the same scale, and mark it as coming from the source. A value the user entered SHALL always take precedence.

#### Scenario: Only the source has a value
- **WHEN** an activity imported with an intervals.icu RPE of 6 has no RPE entered by the user
- **THEN** reading the activity reports RPE 6 marked as coming from the source

#### Scenario: User value wins
- **WHEN** the user saves RPE 8 for that activity
- **THEN** reading the activity reports RPE 8 marked as entered by the user

#### Scenario: Clearing falls back to the source
- **WHEN** the user saves feedback without an RPE for an activity whose source RPE is 6
- **THEN** reading the activity reports RPE 6 marked as coming from the source

#### Scenario: No value anywhere
- **WHEN** neither the user nor the source has an RPE for an activity
- **THEN** reading the activity reports no RPE

### Requirement: Feedback marks the activity as reviewed
An activity SHALL count as having feedback when the user has saved feedback for it, even if every field was left empty. Source values alone SHALL NOT count as feedback.

#### Scenario: Source values only
- **WHEN** an activity has an RPE from intervals.icu but the user never saved feedback
- **THEN** the activity is reported as having no feedback

#### Scenario: Empty feedback saved
- **WHEN** the user saves feedback with all fields empty
- **THEN** the activity is reported as having feedback

### Requirement: Feedback is never written to the source
Saving feedback SHALL NOT send any request to intervals.icu.

#### Scenario: Save makes no source request
- **WHEN** feedback is saved for an activity
- **THEN** no request is sent to intervals.icu

### Requirement: Feedback survives source updates
User-entered feedback SHALL be kept unchanged when its activity is imported again, edited at the source, or rebuilt from raw data. It SHALL be removed only when its activity is removed.

#### Scenario: Activity edited at the source
- **WHEN** an activity with feedback is renamed in intervals.icu and the next poll replaces it
- **THEN** the feedback is unchanged

#### Scenario: Rebuild from raw
- **WHEN** normalized records are rebuilt from raw data
- **THEN** all feedback is unchanged

#### Scenario: Activity deleted at the source
- **WHEN** an activity with feedback is deleted at the source and removed locally
- **THEN** its feedback is removed with it

### Requirement: Feedback form on the detail screen
The activity detail screen SHALL offer a feedback form with RPE 1-10, feel 1-5 and a comment, prefilled with the current values, where source values are visibly marked as such. Saving SHALL be the screen's primary action.

#### Scenario: Prefilled from the source
- **WHEN** the user opens an activity whose only RPE comes from intervals.icu
- **THEN** the form shows that RPE marked as from intervals.icu

#### Scenario: Save on screen
- **WHEN** the user picks RPE 7, feel 4, writes a comment and presses Save
- **THEN** the feedback is stored, the form shows the saved values as the user's own, and the activity no longer carries the "no feedback" marker in the list
