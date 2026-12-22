# activity-feedback Specification

## Purpose

The athlete's subjective view of each activity (RPE, feel, comment), used e.g. for session-RPE load.

## Requirements

### Requirement: Feedback values
Each activity SHALL have at most one feedback record with an optional RPE (whole number 1-10), feel (whole number 1-5, 1 very poor, 5 very good) and comment (max 2000 characters).

#### Scenario: Save full feedback
- **WHEN** a client saves RPE 7, feel 4 and the comment "Legs heavy after yesterday"
- **THEN** reading the activity returns those values

#### Scenario: Save again replaces
- **WHEN** feedback is saved for an activity that already has feedback
- **THEN** it still has one feedback record, with the new values

#### Scenario: Out-of-range value rejected
- **WHEN** a client saves RPE 11 or feel 0
- **THEN** the service answers with a validation error and the feedback is unchanged

#### Scenario: Feedback for unknown activity
- **WHEN** a client saves feedback for an unknown activity ID
- **THEN** the service answers 404 with a JSON error

### Requirement: Source values as starting values
Without a user-entered RPE or feel, the service SHALL report the intervals.icu value converted to the same scale, marked as coming from the source. A user value SHALL always take precedence.

#### Scenario: Only the source has a value
- **WHEN** an activity has intervals.icu RPE 6 and no user RPE
- **THEN** reading it reports RPE 6 marked as coming from the source

#### Scenario: User value wins
- **WHEN** the user saves RPE 8 for that activity
- **THEN** reading it reports RPE 8 marked as entered by the user

#### Scenario: Clearing falls back to the source
- **WHEN** the user saves feedback without RPE for an activity whose source RPE is 6
- **THEN** reading it reports RPE 6 marked as coming from the source

#### Scenario: No value anywhere
- **WHEN** neither the user nor the source has an RPE
- **THEN** reading it reports no RPE

### Requirement: Feedback is never written to the source
Saving feedback SHALL NOT send any request to intervals.icu.

#### Scenario: Save makes no source request
- **WHEN** feedback is saved
- **THEN** no request is sent to intervals.icu

### Requirement: Feedback survives source updates
User feedback SHALL stay unchanged when its activity is re-imported, edited at the source or rebuilt from raw, and SHALL be removed only with its activity.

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
The detail screen SHALL show, without a "Feedback" heading, the RPE as "n/10", next to it the feel as a face colored from the danger color (1) to the success color (5) with its label, and below them the comment if any. Source values SHALL look like user values, with no source marking. Edit mode SHALL offer RPE 1-10 and feel 1-5 as sliders (feel with face steps) and a comment field, prefilled with the current values.

#### Scenario: Prefilled from the source
- **WHEN** the user opens an activity whose only RPE is 6 from intervals.icu
- **THEN** the detail shows RPE 6/10 without mentioning intervals.icu, and edit mode is prefilled with 6

#### Scenario: Save on screen
- **WHEN** the user picks RPE 7, feel 4, writes a comment in edit mode and saves
- **THEN** the feedback is stored, edit mode closes and the detail shows 7/10, the feel 4 face with its label and the comment

#### Scenario: Feel face colors
- **WHEN** an activity with feel 1 is shown, then one with feel 5
- **THEN** the first shows a sad face in the danger color, the second a happy face in the success color

#### Scenario: No comment
- **WHEN** an activity without a comment is shown outside edit mode
- **THEN** no comment area and no "Comment" label are shown

### Requirement: RPE color and comment label
The RPE number SHALL be colored on a scale from the success color (1) to the danger color (10), and the comment SHALL be shown under a small "Comment" label.

#### Scenario: RPE colored by effort
- **WHEN** an activity with RPE 1 is shown, then one with RPE 10
- **THEN** the 1 is in the success color and the 10 in the danger color

#### Scenario: Comment labeled
- **WHEN** an activity with the comment "Legs heavy" is shown
- **THEN** "Legs heavy" is below RPE and feel under a "Comment" label
