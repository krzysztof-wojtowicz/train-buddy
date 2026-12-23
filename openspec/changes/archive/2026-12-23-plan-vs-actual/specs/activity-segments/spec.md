# Spec Delta

## ADDED Requirements

### Requirement: Per-step plan scores
A paired plan match SHALL also give each pair its own score: the pair score of the plan match formula x 100, rounded, in planned order. An approximate match SHALL have no per-step scores. The overall score SHALL stay as defined.

#### Scenario: Scores per pair
- **WHEN** a workout of two 600 s steps at intensity 1.0 is paired with segments of 480 s at 1.0 and 600 s at 0.85
- **THEN** the step scores are 80 and 90 and the overall score is 85

#### Scenario: No step scores when approximate
- **WHEN** a match is approximate
- **THEN** it has no per-step scores
