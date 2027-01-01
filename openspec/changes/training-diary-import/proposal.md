# Proposal

## Why

The user kept training diaries in two spreadsheets from June 2021 to February 2023 and from May to September 2024: the plan for each day, notes and how the day felt. The activities of those years are in the app, but what was planned and what the user wrote about them is not. Without it the Planner, the plan match and Claude know nothing of that time.

## What Changes

- A command on the server imports a prepared diary file: planned workouts of past days, comments and feel.
- Planned workouts are matched with the activities of their day as any others. Two workouts of a day are linked in their order when the day has just as many recordings.
- A note becomes the comment of the activity it belongs to. When a workout was not done, the note, often the reason, goes into the workout's note.
- Comment and feel are filled only where the activity has none.
- The file can also name the sport of activities that were orienteering but recorded as a run or trail run.
- Planned workouts of past days are never sent to intervals.icu, and do not make their week look as if something was left to push.

The diary file is prepared once, outside the app and the repository, from the user's spreadsheets: plans written as free text are turned into steps by hand and with a throwaway script, and the user reviews the result. Feel from 1-10 is halved and rounded half up. The repository is public, so it holds the format and made-up examples only.

What the spreadsheets hold (checked on 2027-01-01): 575 days with a plan other than rest or illness, of which 515 have an activity; 603 notes, 511 of them on days with an activity; 688 feel values.

Out of scope: a parser for the spreadsheets in the app, the columns with done values (they are in the recordings), coach feedback, notes of days without a workout or an activity, and an upload in the app.

## Capabilities

### New Capabilities
- `diary-import`: importing past planned workouts, comments and feel from a prepared file.

### Modified Capabilities
- `plan-push`: past workouts that were never sent stay unsent.

## Impact

- Backend: a new module with a command, push rules in `domain/plan.py`. No migration, no new dependency, no frontend change.
- Weekly compliance in Stats and the Planner shows the imported weeks.
- README: how to run the import. Needs `better-segments-and-matching` and the synced activities of those years.
