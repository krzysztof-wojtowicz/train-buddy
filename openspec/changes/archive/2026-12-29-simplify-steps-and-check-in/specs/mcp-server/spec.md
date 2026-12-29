# Spec Delta

## MODIFIED Requirements

### Requirement: Daily state in the training context
The training context SHALL also hold the readiness score with its level, parts and provisional mark, the check-ins of the last 7 days, and the newest VO2 max. Its guidance SHALL tell the client to respect an illness event, or a check-in note that reports illness or injury, when planning.

#### Scenario: Ill athlete
- **WHEN** an illness event covers today and today's check-in has the note "Fever"
- **THEN** the context holds the event, the note and a readiness of at most 24

#### Scenario: No check-ins
- **WHEN** nothing was checked in
- **THEN** the list is empty and the answer is valid

### Requirement: Working guidance
The server SHALL give the client instructions to: read the training context first; preview workout changes and show the proposal; save only after the user agrees; give sports without structure one step with a time and intensity so they carry load; push only when the user asks; and say after saving when a week is not pushed.

#### Scenario: Instructions delivered
- **WHEN** a client connects
- **THEN** it receives instructions covering each of those rules

#### Scenario: Step types explained
- **WHEN** a client connects
- **THEN** the instructions say that an easy continuous session is one warm-up step and any other continuous session one interval step, and name no other type for them
