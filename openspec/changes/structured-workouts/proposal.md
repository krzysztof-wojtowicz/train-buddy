# Proposal

## Why

Planned workouts are typed as intervals.icu workout text in a textarea, which is slow, error-prone (ignored repeat headers, distance steps without an estimate) and unreadable on a phone. The Planner is meant to be the place where the athlete builds the week, and the watch or trainer gets those workouts through intervals.icu. This change replaces the text with a step builder in the style of Garmin's workout editor, plus reusable templates.

## What Changes

- **BREAKING** A planned workout holds a free-text note and a list of structured steps instead of a description. A step has a type (warm up, interval, rest, cool down), a length (time, distance or until lap) and an optional target. A target is heart rate (zone or bpm), pace (zone or absolute) or power (zone or watts); a zone is picked from the athlete's zones, and an absolute target is a single value or a range. A repeat holds steps and a count, and repeats do not nest. The description field, the text parser, the repeat-header rules and their warnings are removed. A migration moves existing descriptions into the note.
- **BREAKING** Manual duration and load are removed; duration and load always come from the estimate.
- Estimate from steps: time steps count as is, and a distance step's time comes from its pace target, else from the family's average speed of the last 8 weeks. Load uses the existing formula with the step's intensity. Zones map through the existing zone table. Absolute targets use thresholds (FTP, LTHR, threshold pace) taken from the newest activity of the sport family, which also supplies the zones shown in the builder. Thresholds and zones come from the athlete's intervals.icu sport settings, read at each sync, with the newest activity as fallback. Without a threshold the step's load, or its time when its distance cannot be converted, makes the estimate incomplete and names the missing threshold. The estimate also returns the expanded segments (duration, intensity, type) used to draw the workout profile.
- Push: the event description is the note, sanitized so intervals.icu never reads it as steps, followed by workout text generated from the steps with cues, `intensity=` and `press lap`. Duration and load are no longer sent.
- Workout dialog:
  - The step builder replaces the description field. Each step is a collapsed summary row that expands in place to edit, one row open at a time.
  - A compact layout: From template in the header, date and sport in one row, name, note, then Steps with the profile above the blocks and the estimate below. A compact calendar picks the date.
  - Steps are reordered by dragging (the block follows the pointer, the others slide aside) and by up/down buttons, also into and out of a repeat.
  - A new workout starts with a 15-minute warm-up at HR zone 1. A new step copies the previous one. "+ Repeat" adds a 5x Interval + Rest block.
  - The profile colors warm-up, cool-down and rest by type and intervals by zone, with hints when a threshold or the average speed is missing.
- Planned tiles show a small workout profile.
- Workout templates: "Save as template" stores sport, name, note and steps, and shows why a save failed. "From template" fills the dialog, and templates can be deleted from that list. A template is not linked to the workouts made from it.
- Out of scope: percent targets, zone ranges, speed (km/h) and cadence targets, ramps, dual targets, nested repeats.

## Capabilities

### New Capabilities
- `workout-library`: stored workout templates, the template API, and saving, inserting and deleting templates from the workout dialog.

### Modified Capabilities
- `intervals-sync`: each sync also reads and stores the athlete's sport settings.
- `training-plan`: workout records hold note and steps. The text estimate requirements are replaced by step-based estimates with thresholds from activities and profile segments. The estimate preview takes steps, and text workouts are migrated.
- `planner`: the workout dialog gets the step builder, the estimate and profile, and the threshold hint. Planned tiles show the profile.
- `plan-push`: event description generated from note and steps.

## Impact

- Backend:
  - Migration `0013_structured_workouts`: `planned_workout` gains `note` and `steps` (JSON text), descriptions move into the note and `description` is dropped. New table `workout_template`.
  - Migration `0014_steps_v2`: manual values dropped, stored steps converted to the revised model.
  - `domain/workout_text.py` is replaced by `domain/workout_steps.py` (pure: validation models, estimate, segments, text generation).
  - `domain/plan.py` (`event_body`), a threshold lookup over `activity.raw_json`, and `api/plan.py` (models, estimate preview, template endpoints).
  - Tests: unit, API, and a contract test against the event fixture.
- Frontend: `api.ts` types, `WorkoutForm.svelte` (builder), new `lib/StepBuilder.svelte` and `lib/ui/WorkoutProfile.svelte`, the planned tile in `routes/planner/+page.svelte`, and template controls in the dialog.
- No new dependency. Manual check: push a test workout with a pace range and a press-lap step and confirm on the watch how they arrive.
