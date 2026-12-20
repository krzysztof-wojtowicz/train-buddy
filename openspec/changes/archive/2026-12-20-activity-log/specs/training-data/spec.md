# Spec Delta

## MODIFIED Requirements

### Requirement: Sport resolved through the mapping
Every stored activity SHALL reference exactly one catalog sport. It is the sport of the activity's per-activity override when the user set one, and otherwise the sport resolved from its external type through the sport mapping. Changing a mapping SHALL change the sport of already stored activities of that type that have no override.

#### Scenario: Unknown type on import
- **WHEN** an activity with an external type that has no mapping is imported
- **THEN** it is stored with the sport `other` and the type is recorded as unmapped

#### Scenario: Mapping change applies to stored activities
- **WHEN** the user maps an external type to a different sport
- **THEN** stored activities of that type without an override report the new sport

#### Scenario: Override takes precedence over the mapping
- **WHEN** a `Run` activity has its sport overridden to `orienteering` and the user then maps `Run` to `trail_run`
- **THEN** that activity still reports `orienteering`, while other `Run` activities report `trail_run`

## ADDED Requirements

### Requirement: Sport override survives source updates
A per-activity sport override SHALL be kept when its activity is imported again, edited at the source (including a type change), or rebuilt from raw data. It SHALL be removed only when its activity is removed or the user clears it.

#### Scenario: Type changed at the source
- **WHEN** an activity overridden to `orienteering` changes its type from `Run` to `TrailRun` in intervals.icu and the next poll replaces it
- **THEN** the activity still reports `orienteering` and its stored external type is `TrailRun`

#### Scenario: Rebuild keeps override
- **WHEN** normalized records are rebuilt from raw data
- **THEN** every sport override is unchanged

### Requirement: Source subjective values
The system SHALL store, as part of the normalized activity, the perceived exertion and feel values the source provides for it, on the scales used by activity feedback, so they can serve as starting values. They are replaced whenever the activity is imported again.

#### Scenario: Source RPE and feel stored
- **WHEN** an activity is imported with an intervals.icu RPE of 6 and a feel value
- **THEN** the stored activity holds the source RPE 6 and the source feel converted to the feedback scale

#### Scenario: Source values absent
- **WHEN** an activity is imported without RPE or feel
- **THEN** the stored activity holds no source RPE and no source feel
