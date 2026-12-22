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
The activity detail screen SHALL show, without a "Feedback" heading, the current RPE as "n/10", next to it the current feel as a face colored from the danger color (1, very poor) to the success color (5, very good) with its label, and below them the comment when there is one. Source values SHALL be shown like user values, with no source marking. In edit mode it SHALL offer RPE 1-10 and feel 1-5 as sliders (feel with face steps) and a comment, prefilled with the current values.

#### Scenario: Prefilled from the source
- **WHEN** the user opens an activity whose only RPE is 6 from intervals.icu
- **THEN** the detail shows RPE 6/10 with no mention of intervals.icu, and edit mode is prefilled with 6

#### Scenario: Save on screen
- **WHEN** the user picks RPE 7, feel 4, writes a comment in edit mode and presses Save
- **THEN** the feedback is stored, edit mode closes and the detail shows RPE 7/10, a feel 4 face with its label and the comment

#### Scenario: Feel face colors
- **WHEN** the detail of an activity with feel 1 is shown, and then one with feel 5
- **THEN** the first shows a sad face in the danger color and the second a happy face in the success color

#### Scenario: No comment
- **WHEN** the detail of an activity without a comment is shown
- **THEN** no comment area and no "Comment" label are shown outside edit mode

### Requirement: RPE color and comment label
On the detail screen the RPE number SHALL be colored on a scale from the success color (1, easy) to the danger color (10, maximal), and the comment SHALL be shown under a small "Comment" label.

#### Scenario: RPE colored by effort
- **WHEN** the detail of an activity with RPE 1 is shown, and then one with RPE 10
- **THEN** the first shows the 1 in the success color and the second the 10 in the danger color

#### Scenario: Comment labeled
- **WHEN** the detail of an activity with the comment "Legs heavy" is shown
- **THEN** "Legs heavy" is shown below the RPE and feel under a "Comment" label
