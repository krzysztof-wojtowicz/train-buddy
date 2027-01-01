# Design

## Context

- Planning is forward only: the API refuses past dates, so the import writes to the database like `app.garmin_export` does.
- Matching happens on each read (`match_day`), and the user's choice is `activity_annotation.workout_link` (`better-segments-and-matching`).
- `push_ops` creates an event for every workout of a week without one, whatever its date. An imported week would offer Push and send years-old workouts.
- The spreadsheets have one row per day with one note and one feel, also on days with two sessions ("A." and "B.").

## Goals / Non-Goals

**Goals:** a small importer that knows nothing of the spreadsheets; repeatable; the user's existing data wins.

**Non-Goals:** a general import format, undo inside the app (restore the backup).

## Decisions

**D1. A prepared JSON file instead of a parser.** About 575 plans in changing shorthand are translated once; a parser would be larger than the importer and used one time. The file is validated with the models the API uses for workouts.

```json
{"days": [{
  "date": "2020-05-12",
  "comment": "for the whole day", "feel": 4,
  "workouts": [{"sport_key": "run", "name": "Easy run", "note": "", "steps": [], "comment": null}]
}]}
```

**D2. A command, as for the Garmin export:** `python -m app.diary_import <file>`. The file is read and validated first, then everything is written in one transaction. The output has counts only, no text of the diary.

**D3. Repeatable.** A workout is added unless the day has one with the same sport and name. So a second run changes nothing, and a corrected file can add what is new. Nothing is deleted.

**D4. Order of two sessions.** When a day has several workouts of one sport family and exactly as many recordings of at least 5 minutes of that family, they are linked in order of start time, unless an activity already has a link. Otherwise the automatic matching decides.

**D5. Where texts go.** A workout's own comment goes to its activity. The comment and feel of the day go to the longest activity that fulfils a workout of the day, else to the longest activity of the day that is not of the gym family, else to the longest. Without any activity the day's comment is added to the first workout's note. A comment without activity and workout is dropped and counted. This is decided once, at import, so the activities must be synced before.

**D6. Filling only gaps.** A comment is written when the activity has none, feel when neither the user nor intervals.icu gave one.

**D7. Past workouts are not pushed.** A workout dated before the current date gets no new event; updates and deletions of sent ones still go out. A week is `pushed` when a sent workout is in it and nothing waits, `empty` when none was sent. This holds for hand-made workouts too: a workout for a past day is of no use on a watch.

**D8. Sports of activities in the same file**, as `"sports": {"<activity ID>": "<sport key>"}`. IDs come from intervals.icu and are the same in every installation, so one file serves development and the server. It uses the sport override of the app, which the user can change or clear. Livelox links come the same way, as `"livelox": {"<activity ID>": "<address>"}`.

## Risks / Trade-offs

- [A plan is translated wrongly] → the original text stays in the name or the note, and the user reviews the file.
- [Strength work in a run's plan is often not recorded] → it becomes its own workout only on days with a gym recording, else it stays in the run's text, so done work is not shown as skipped.
- [Activities missing on the server] → comments would end up in workout notes; the README says to check the sync first, and the command prints how many days had an activity.

## Migration Plan

1. Release, wait until Settings shows the history as imported, back up.
2. Copy the file to the Pi, run the command, compare the counts, delete the file.
3. Rollback: restore the backup.
