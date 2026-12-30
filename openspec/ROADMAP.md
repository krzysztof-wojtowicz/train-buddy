# Planned changes

Ideas agreed on but not yet proposed. Turn one into a change with the openspec-propose skill and remove it from this list. Listed in order.

## 1. garmin-export-history

Garmin's data export holds history that intervals.icu may not take over. The user's file covers daily summaries (resting heart rate) and sleep since 2019, VO2 max since 2022, and health status (check whether it holds HRV) since 2025. The app reads VO2 max and the HRV range from Garmin for the last 365 days only.

- First compare with what intervals.icu shows after its own Garmin import; import only what is missing.
- Never overwrite a value that intervals.icu or Garmin's API already gives.
