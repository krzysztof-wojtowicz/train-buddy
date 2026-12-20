# Spec Delta

## MODIFIED Requirements

### Requirement: Estimate from workout text
The service SHALL estimate a workout's duration and load from step lines (`- <duration> <target>`) of its description. Durations use `h`, `m` and `s` (e.g. `1h30m`, `90s`). Targets are a percentage, a percentage range (its midpoint) or a zone `Z1`-`Z7`. Load SHALL be the sum over steps of hours times intensity squared times 100, rounded.

#### Scenario: Steps with repeats
- **WHEN** the description is "- 10m Z2", a blank line, a line "3x", "- 4m 95%", "- 2m 55%", a blank line and "- 10m 50%"
- **THEN** the estimate is 2280 s and load 32, and it is complete

#### Scenario: Percentage range
- **WHEN** the description is "- 1h 55-65%"
- **THEN** the estimate is 3600 s and load 36

#### Scenario: Zone intensities
- **WHEN** a step targets a zone
- **THEN** its intensity is 0.50, 0.65, 0.80, 0.95, 1.10, 1.30 or 1.50 for Z1 to Z7

#### Scenario: Labelled repeat block
- **WHEN** the description has a line "Main set 4x" followed by "- 5m 100%" and "- 1m 50%"
- **THEN** both steps count four times, giving 1440 s

## ADDED Requirements

### Requirement: Repeat headers start a block
A repeat header (a line ending in `<N>x`, e.g. `3x` or `Main set 4x`) SHALL apply only when it is the first line of the description or follows a blank line, as in intervals.icu. Any other repeat header SHALL be ignored, its steps counted once, and the estimate SHALL list the ignored header lines.

#### Scenario: Repeat header inside a block
- **WHEN** the description is "- 10m Z2", a line "3x", "- 4m 95%", "- 2m 55%", a blank line and "- 10m 50%"
- **THEN** the estimate is 1560 s and load 18, and it lists "3x" as ignored

#### Scenario: Header after a blank line
- **WHEN** a blank line precedes the "3x" line in that description
- **THEN** the estimate is 2280 s and lists no ignored header

#### Scenario: Header after free text
- **WHEN** the description is "Warm up well", a line "2x" and "- 5m Z3"
- **THEN** the estimate is 300 s and lists "2x" as ignored
