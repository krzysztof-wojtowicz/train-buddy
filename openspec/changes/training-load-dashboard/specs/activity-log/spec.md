# Spec Delta

## ADDED Requirements

### Requirement: Training load in the activity API
The activity list and detail API SHALL include each activity's training load and its method, as defined by the training-load capability.

#### Scenario: Load in the list
- **WHEN** a client requests the activity list and a stored run has source load 42 from heart rate
- **THEN** that run's entry holds load 42 and method `hr`

#### Scenario: Load in the detail
- **WHEN** a client requests a 60-minute strength session without a source load and with a user RPE of 7
- **THEN** the response holds load 70 and method `rpe`

### Requirement: Training load on the activity screens
The Activities list and the activity detail screen SHALL show each activity's load with a short method label (Power, Pace, HR, Source, RPE). An activity with method `none` SHALL show no load.

#### Scenario: Load shown in the list
- **WHEN** the list shows a run with load 42 from heart rate
- **THEN** its entry shows "42" with the label "HR"

#### Scenario: Feedback changes the shown load
- **WHEN** the user saves RPE 9 on the detail screen of a 60-minute strength session without a source load
- **THEN** the detail screen shows load 90 with the label "RPE" without a reload

#### Scenario: No load shown
- **WHEN** an activity has method `none`
- **THEN** neither the list entry nor the detail screen shows a load
