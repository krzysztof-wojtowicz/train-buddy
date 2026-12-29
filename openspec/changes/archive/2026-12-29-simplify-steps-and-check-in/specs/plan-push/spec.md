# Spec Delta

## MODIFIED Requirements

### Requirement: Workout text from steps
Each step SHALL become one line "- <cue> <length> <target> intensity=<type>". The cue is Warm up, Interval, Rest, Cool down or Other; an Other step has no ` intensity=` part. Time is written as h/m/s, distance in km when whole kilometers and in mtr otherwise, and a lap length as its planned time followed by "press lap". A repeat SHALL become a blank line, "<count>x", its step lines and a blank line.

#### Scenario: Intervals run
- **WHEN** a run has 15 min HR zone 1, a repeat 10x of 1000 m at 3:30/km and 2 min HR zone 1, and 15 min HR zone 1
- **THEN** the steps text is "- Warm up 15m Z1 HR intensity=warmup", blank, "10x", "- Interval 1km 3:30/km Pace intensity=interval", "- Rest 2m Z1 HR intensity=rest", blank, "- Cool down 15m Z1 HR intensity=cooldown"

#### Scenario: Other step
- **WHEN** a run has a 5 min step of type other at heart-rate zone 2
- **THEN** its line is "- Other 5m Z2 HR"

#### Scenario: Targets written
- **WHEN** steps target power zone 3, power 200-240 W, heart rate 150-160 bpm, pace zone 2 and a pace range 3:35 to 3:25 per km
- **THEN** their targets read "Z3", "200-240w", "150-160bpm HR", "Z2 Pace" and "3:35-3:25/km Pace"

#### Scenario: Lap step
- **WHEN** a warm-up until lap, planned at 10 min, targets heart-rate zone 1
- **THEN** its line is "- Warm up 10m press lap Z1 HR intensity=warmup"

#### Scenario: Swim pace
- **WHEN** a swim interval of 100 m targets 1:45 per 100 m
- **THEN** its line is "- Interval 100mtr 1:45/100m Pace intensity=interval"

#### Scenario: Steady step
- **WHEN** a steady run is one 45 min warm-up at heart-rate zone 2
- **THEN** its line is "- Warm up 45m Z2 HR intensity=warmup"
