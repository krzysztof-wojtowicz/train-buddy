# Planned changes

Ideas agreed on but not yet proposed. Turn one into a change with the openspec-propose skill and remove it from this list. Listed in order.

## 1. vo2max-history

A chart of VO2 max over time. Needs `garmin-export-history`, which stores running VO2 max back to 2019; today the app shows only the current value with its 14-day change.

- Running and cycling; cycling has only a few values, the first in September 2025.
- Values come on some days only, so the chart must cope with gaps.
- Older values are whole numbers, those from Garmin's API have decimals.
- The Health range ends at 366 days; the chart needs a longer one to show the whole history.
- Decide whether to mark watch changes: the Forerunner 955 replaced the 735XT in June 2022, and the estimates may not be comparable.

## 2. first-days-fixes

Fixes and small improvements found during the first days of daily use. Collect them here as they come up, then propose them as one change.

## 3. training-diary-import

Import the old training history from the training diaries kept in Google Sheets: the notes and the planned workouts.

- Look at the sheets first: their layout, how it changed over the years and which period they cover.
- Decide how a diary entry is matched to an activity already imported from intervals.icu, and what happens to entries without one.
- Decide where the notes go and how planned workouts written as free text are stored.
- Past planned workouts must not be sent to intervals.icu or the watch.
- The repository is public: no diary content in code, tests or docs.
