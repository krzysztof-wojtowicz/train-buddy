# Tasks

## 1. Push rules

- [x] 1.1 No new events for past workouts and the new push state (design D7); verify with unit and API tests for the scenarios of "Past workouts are not sent" and "Push state of a week"

## 2. Import command

- [x] 2.1 File models and validation (D1, D2); verify with tests for "Invalid file" and "Date not in the past"
- [x] 2.2 Store workouts, links, comments and feel (D3-D6), tested with made-up days; verify with tests for the remaining scenarios of `diary-import`
- [x] 2.3 README: run the import on the server and in development; verify by running the documented command
- [x] 2.4 Sports of activities (D8); verify with tests for "Sport of past activities"
- [x] 2.5 Livelox links (D8); verify with tests for "Livelox links of past activities"

## 3. The diary file (private, outside the repository)

- [x] 3.1 Turn the plans of both spreadsheets into workouts with steps, split two sessions and their notes, convert feel; verify that every day with a plan is either a workout or listed as rest, travel or illness, and that every file entry passes the import's validation
- [x] 3.2 Write a readable overview for the user's review next to the file

## 4. Integration check

- [x] 4.1 Import the file into a scratch database with the activities of the diary's days; check the counts, the match rate and a sample of weeks in the Planner at 1512 px and 402 px; run it twice
- [x] 4.2 Check that no diary content is in the repository
- [x] 4.3 Run all quality gates of `CLAUDE.md` after the last edit; verify that all pass
