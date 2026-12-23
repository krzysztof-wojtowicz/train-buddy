Recorded intervals.icu responses, anonymized and reviewed for personal data. Re-record from `backend/` with `PYTHONPATH=. uv run python scripts/record_intervals_fixtures.py [--dynamics|--athlete]`.

- `activities.json`, `wellness.json`, `streams_{outdoor,indoor,virtual_ride}.json`: written by the script without flags.
- `streams_run_dynamics.json` (`--dynamics`): newest Garmin run, 300 samples, with the running-dynamics channels stance_time (ms), stance_time_balance (% left), vertical_oscillation (mm), vertical_ratio (%) and step_length (mm) next to the usual ones. intervals.icu has no GAP stream (`gap` is rejected with 422).
- `event.json`: recorded by hand (2026-12-20), the response to creating a WORKOUT event; athlete, creator, client, calendar and uid nulled, event deleted after recording.
- `athlete.json` (`--athlete`): only `sportSettings` entries with `types`, `ftp`, `lthr`, `threshold_pace` (m/s), `hr_zones` (bpm), `power_zones` and `pace_zones` (% upper bounds).
