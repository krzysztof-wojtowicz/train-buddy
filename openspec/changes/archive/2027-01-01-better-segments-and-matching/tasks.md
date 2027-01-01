# Tasks

## 1. Segments from heart rate

- [x] 1.1 Map heart rate onto the zone scale and use it in the signal and in the segments of an estimate (design D1, D2, D6); verify with unit tests for the scenarios of "Segment intensity" and "Easy run in bpm"
- [x] 1.2 Detection limits for heart rate (D5); verify with unit tests for the scenarios of "Detected segments"
- [x] 1.3 Classify run laps by contrast with their neighbours (D4); verify with unit tests for the scenarios of "Segment classification"
- [x] 1.4 Migration `0028`, storing both intensities and a new segments key (D3, D9); verify with a migration test and the storage tests
- [x] 1.5 Match in the measure of the planned target (D6); verify with unit tests for the scenarios of "Plan match formula"

## 2. Matching

- [x] 2.1 New order of automatic matching (D7); verify with unit tests for the scenarios of "Matching activities to planned workouts"
- [x] 2.2 `workout_link` in matching and in the activity API (D8); verify with API tests for the scenarios of "Workout chosen for an activity"
- [x] 2.3 Planned workout picker in edit mode; verify with page tests for the scenarios of "Planned workout picker"

## 3. Integration check

- [x] 3.1 With the activities imported from intervals.icu, read through the API of the running app: compare lap types with the workouts described in the training diary, tune the limits of D4 and D5, and measure the recomputation at start; write the results into the design
- [x] 3.2 Check laps, profile and the picker in the browser at 1512 px and 402 px on a scratch database with these activities
- [x] 3.3 Run all quality gates of `CLAUDE.md` after the last edit; verify that all pass

## 7. Plan match found wrong on the diary

- [x] 7.1 Distance steps compared by distance; planned time at the speed that was run; intervals without a target estimated at threshold pace; unit tests
- [x] 7.2 Extra laps joined to their step, parts of each step in the detail API and MCP; unit tests
- [x] 7.3 Plan step table with distances and joined laps; page tests; checked on the 10x300 m run of 2024-08-14
