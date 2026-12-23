# Spec Delta

## REMOVED Requirements

### Requirement: Event content
**Reason**: Manual duration and load are removed, so the event no longer carries them.
**Migration**: See "Event content from steps".

## ADDED Requirements

### Requirement: Event content from steps
Each pushed workout SHALL become an all-day WORKOUT event on its local date with its name, a description made of its note and its steps as workout text, the intervals.icu type of its sport and the indoor flag for indoor sports. Duration and load SHALL NOT be sent; intervals.icu computes them from the text.

#### Scenario: Indoor ride
- **WHEN** an `indoor_ride` workout "Sweet spot" with note "Keep cadence high" and one 10-minute interval step at power zone 2 on 2026-12-22 is pushed
- **THEN** the event has category WORKOUT, start 2026-12-22T00:00:00, type `VirtualRide`, that name, description "Keep cadence high", blank line, "- Interval 10m Z2 intensity=interval", the indoor flag, and no moving time or training load

#### Scenario: Workout without steps
- **WHEN** a padel workout with note "Club night" and no steps is pushed
- **THEN** the event has type `Padel`, description "Club night", and no moving time or training load

### Requirement: Workout text from steps
Each step SHALL become one line "- <cue> <length> <target> intensity=<type>". The cue is Warm up, Interval, Rest or Cool down. Time is written as h/m/s, distance in km when whole kilometers and in mtr otherwise, and a lap length as its planned time followed by "press lap". A repeat SHALL become a blank line, "<count>x", its step lines and a blank line.

#### Scenario: Intervals run
- **WHEN** a run has 15 min HR zone 1, a repeat 10x of 1000 m at 3:30/km and 2 min HR zone 1, and 15 min HR zone 1
- **THEN** the steps text is "- Warm up 15m Z1 HR intensity=warmup", blank, "10x", "- Interval 1km 3:30/km Pace intensity=interval", "- Rest 2m Z1 HR intensity=rest", blank, "- Cool down 15m Z1 HR intensity=cooldown"

#### Scenario: Targets written
- **WHEN** steps target power zone 3, power 200-240 W, heart rate 150-160 bpm, pace zone 2 and a pace range 3:35 to 3:25 per km
- **THEN** their targets read "Z3", "200-240w", "150-160bpm HR", "Z2 Pace" and "3:35-3:25/km Pace"

#### Scenario: Lap step
- **WHEN** a warm-up until lap, planned at 10 min, targets heart-rate zone 1
- **THEN** its line is "- Warm up 10m press lap Z1 HR intensity=warmup"

#### Scenario: Swim pace
- **WHEN** a swim interval of 100 m targets 1:45 per 100 m
- **THEN** its line is "- Interval 100mtr 1:45/100m Pace intensity=interval"

### Requirement: Open top zone sent as its lower bound
A zone target whose zone has no upper bound in the athlete's zones SHALL be written as that zone's lower bound as an absolute target, so devices do not aim at an arbitrary middle of an open range. Without known zones the zone SHALL be written as a zone.

#### Scenario: Power zone 7
- **WHEN** an interval targets power zone 7 and the ride power zone 7 starts at 301 W with no upper bound
- **THEN** its target reads "301w"

#### Scenario: Zones unknown
- **WHEN** an interval targets power zone 7 and no ride power zones are known
- **THEN** its target reads "Z7"

### Requirement: Note never read as steps
In the description the note SHALL come first, followed by a blank line and the steps text when there are steps. A note line starting with "-" SHALL have that dash replaced by "•", and a note line ending in "<N>x" SHALL get a trailing ".", so intervals.icu never reads the note as steps or repeats.

#### Scenario: Note with a dash line
- **WHEN** the note is "Plan:", "- easy first half" and "Main 3x"
- **THEN** the description starts with "Plan:", "• easy first half" and "Main 3x."

#### Scenario: Steps without note
- **WHEN** a workout has steps and an empty note
- **THEN** the description is the steps text only
