# Proposal

## Why

"Steady" overlaps with "Warm up" and "Interval": an easy run and a continuous tempo can be written either way, and six types do not fit the toggle on a phone. The "Ill or injured" checkbox repeats what an illness event in the calendar or the check-in note already says.

## What Changes

- **BREAKING** (API and stored data): the step and segment type `steady` is removed. Five types stay: warm up, interval, rest, cool down, other. A 45 min easy run is one warm-up; a continuous 6 km is one interval.
- Stored steps, templates, segments and corrections are converted once, by intensity: zone 1-2 becomes a warm-up, any other intensity an interval, none becomes other.
- Laps of finished activities are typed by a simpler rule without `steady`.
- **BREAKING** (API and stored data): the check-in loses its illness-or-injury flag. A past flag is kept as text in that day's note.
- Readiness is limited to 24 while an illness event covers the day, instead of by the checkbox.
- The MCP guidance names the remaining types and the illness event.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `training-plan`: step types, conversion of stored steps
- `workout-editor`: types in the builder, colors of the profile
- `plan-push`: cues sent to intervals.icu
- `activity-segments`: classification, conversion of stored segments
- `activity-analysis`: type chips
- `check-in`: record and form without the flag
- `readiness`: illness event limits the score
- `mcp-server`: guidance and training context

## Impact

- Backend: `domain/workout_steps.py`, `domain/segments.py`, `domain/check_in.py`, `domain/readiness.py`, `api/check_in.py`, `api/readiness.py`, `mcp/server.py`, `mcp/read.py`, migration `0023`.
- Frontend: `lib/steps.ts`, `lib/api.ts`, `lib/StepBuilder.svelte`, `lib/LapsTable.svelte`, `lib/ui/WorkoutProfile.svelte`, `lib/CheckInCard.svelte`, `lib/tokens.css`.
- Workouts already pushed keep their old text in intervals.icu until they are pushed again.
- Second of three changes, after `mobile-foundations`, before `responsive-polish`.
