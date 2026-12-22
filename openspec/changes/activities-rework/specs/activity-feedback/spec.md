# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: RPE color and comment label
On the detail screen the RPE number SHALL be colored on a scale from the success color (1, easy) to the danger color (10, maximal), and the comment SHALL be shown under a small "Comment" label.

#### Scenario: RPE colored by effort
- **WHEN** the detail of an activity with RPE 1 is shown, and then one with RPE 10
- **THEN** the first shows the 1 in the success color and the second the 10 in the danger color

#### Scenario: Comment labeled
- **WHEN** the detail of an activity with the comment "Legs heavy" is shown
- **THEN** "Legs heavy" is shown below the RPE and feel under a "Comment" label

## REMOVED Requirements

### Requirement: Feedback marks the activity as reviewed
**Reason**: The "no feedback" marker it powered is removed from the Activities screen; nothing else uses the flag.
**Migration**: None. The list and detail API no longer report `has_feedback`. Whether the user saved feedback still decides between user and source values (see "Source values as starting values").
