# Proposal

## Why

The first days of daily use showed a few gaps: the Dashboard opens with more history than is looked at daily, alcohol is not tracked although it explains poor sleep and HRV, a skipped workout cannot say why it was skipped, and an activity does not say which planned workout it was.

## What Changes

- The Dashboard opens with the last 4 weeks.
- The check-in asks "Alcohol yesterday": None, Some or A lot. Health counts the days, the Planner shows the answer in the check-in details, and Claude can read it.
- The note of a past workout, done or skipped, can be added and edited. The rest of it stays read-only.
- The activity detail shows the name of the planned workout under its title.
- The Planner header gets a week picker, so that a week of 2022 is a few clicks away. Its years start with the birth date, or with 2000.
- Health shows the note of the day under the cursor instead of a list of notes.
- The VO2 max chart shows both values at every position of the cursor.
- An orienteering activity can have a Livelox link, shown as a tag and entered in edit mode.
- The text about the sport mapping is gone; the reset button sits beside the sport picker.

Out of scope: alcohol in the readiness score, a chart of alcohol, amounts in units.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `dashboard`: default range.
- `check-in`: alcohol of the day before.
- `settings`: the birth date also starts the week picker.
- `health`, `planner`, `mcp-server`: show it; note at the cursor, VO2 max legend, week picker.
- `workout-editor`, `training-plan`: note of a past workout.
- `activity-log`: planned workout and Livelox link in the header, sport reset.

## Impact

- Backend: migrations `0029` and `0030`, check-in and activity fields, two new endpoints.
- Frontend: Dashboard, check-in card, Health, Planner dialog, activity detail.
