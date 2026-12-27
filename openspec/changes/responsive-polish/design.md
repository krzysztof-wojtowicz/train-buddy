# Design

## Context

See proposal.md - Why. Most width problems share one cause: components switch layout by the viewport while a sidebar and side safe areas take 200 px or more from them. At 874 px the activity page already used two columns, and the laps table left its card. "Phone" and the reference devices are defined in the design of `mobile-foundations`.

## Goals / Non-Goals

**Goals:** layout by the width a component has; one gauge and one tile layout for all their uses.

**Non-Goals:** new metrics; history charts of VO2 max; new thresholds or zones editing; a redesign of the visual style.

## Decisions

### D1. Container queries
The page content and each card that changes layout get `container-type: inline-size`. Viewport media stay only for the navigation, dialogs and sheets. Page breakpoints: activity page two columns from 60rem of content, Settings from 700 px. Grids use `minmax(0, 1fr)`; values are `white-space: nowrap`, names ellipsize.

### D2. Activity page
Order in the document: summary and map, combined chart, laps, zones, per-metric charts. From 60rem laps and zones share a row, `minmax(0, 2fr) minmax(16rem, 1fr)`. On an iPhone on its side this is one column.

`LapsTable`: the card is the container. From 34rem one line per lap in aligned columns (number, chip, time, distance, pace or speed, heart rate, power). Below that a two-line grid per lap: the second line holds pace, heart rate and power, muted. Still one `<table>` for screen readers, with `display: grid` on its rows and explicit roles. The same applies to plan steps, whose phone rule moves from the viewport to the card, at 42rem because long pace targets overflow one line at 34rem.

Chip: tint `color-mix(in oklab, <step color> 22%, transparent)`, `--radius-sm`, one line, the zone as muted text inside it, equal width within a table. No side bar. The same look goes to the threshold chips (D7), as the heat cells on Stats have it.

`ZoneBars` already has a container query at 22rem; its fixed columns become `auto` and the limit moves up until "< 150 bpm", percent and time fit at 260 px.

### D3. Map that cannot start
Creating the map throws without WebGL2 and took the whole page down. `ActivityMap` catches it and reports the same "failed" state as a module that does not load.

### D4. Activity tile
`SportTile` and `ActivityMeta` become one grid for Last activity and Activities:
```
narrow (< 34rem of tile)             wide
[icon] Name.................         [icon] Name   date          [profile][track]
       date            [track]              52 min 10.2 km 64 HR 7/10 :)
52 min  10.2 km  64 HR  7/10  :)
[profile full width]
```
Values are a wrapping flex row with a gap and no divider element; load, RPE and feel are told apart by their unit or face and the muted tone. The week tile of the Planner keeps its own layout. "RPE and feel not set" stays on Last activity only; a list tile without feedback says nothing.

### D5. One gauge
`lib/ui/Gauge.svelte`, an SVG arc of 240 degrees with its text in the middle, two modes:

- `fill`: a track in `--surface-2` and an arc filled to `value / 100` in one color. Used for readiness with `READINESS_TONES`. Thin stroke, no ticks, no gradient.
- `bands`: five equal arcs and a small triangular pointer on the outer edge. Equal arcs keep every band readable; the pointer is placed proportionally inside its band, with 10 units as the width of the open first and last band, clamped at both ends.

Tokens `--rating-1` to `--rating-5` (red, orange, green, blue, purple), reused from existing hues where they match. The rating is always written too, so color is never alone. `role="meter"` with a text value. On a change the fill moves in 300 ms, at once under reduced motion. Only one main figure per card: in Performance the two gauges are one row of equals, and race times are quieter below.

### D6. Performance data
`domain/performance.py` stays pure and gets:

- `RATINGS`: the limits below, by sex and decade. Source: Garmin, "VO2 Max. Standard Ratings" (Forerunner 965 owner's manual, data reprinted there from The Cooper Institute).

| | 20-29 | 30-39 | 40-49 | 50-59 | 60-69 | 70-79 |
|---|---|---|---|---|---|---|
| Men: Fair | 41.7 | 40.5 | 38.5 | 35.6 | 32.3 | 29.4 |
| Men: Good | 45.4 | 44 | 42.4 | 39.2 | 35.5 | 32.3 |
| Men: Excellent | 51.1 | 48.3 | 46.4 | 43.4 | 39.5 | 36.7 |
| Men: Superior | 55.4 | 54 | 52.5 | 48.9 | 45.7 | 42.1 |
| Women: Fair | 36.1 | 34.4 | 33 | 30.1 | 27.5 | 25.9 |
| Women: Good | 39.5 | 37.8 | 36.3 | 33 | 30 | 28.1 |
| Women: Excellent | 43.9 | 42.4 | 39.7 | 36.7 | 33 | 30.9 |
| Women: Superior | 49.6 | 47.4 | 45.3 | 41.1 | 37.8 | 36.7 |

- **14 days, not 7**: Garmin updates VO2 max only after suitable activities, often less than weekly (the stored cycling and running values are a week apart), so 7 days would mostly show nothing or noise. The earlier value is `newest(values, today - 14 days)` of the same source.
- **Estimates**: today's threshold is one stored settings row without history, but every activity payload carries the threshold pace of its day. The earlier pace is the one of the newest run at least 14 days old, within `VO2MAX_DAYS` before that. It changes rarely, so "No change" is the usual answer, and an honest one. No history table is added.

`Vo2maxOut` gains `previous {value, date}`, `rating` and `limits`; `RaceOut` gains `previous_seconds`. Colors: improvement success, decline warning, not danger: two weeks of easy training are no alarm.

### D7. Settings
One grid with two equal columns and stretched rows from 700 px of content: Sync | Athlete notes; Thresholds (both columns); Athlete | Weather; Calendar | Claude. The pairs have similar lengths, so equal heights leave little empty space; the document order is the phone order. Alternative: two independent columns as today. Rejected: their edges never line up.

- **Sync**: a small table, one row per source (name, state dot, last read or reason), then counts, then "Sync now" with "Reads intervals.icu and Garmin" beside it. The API already returns both.
- **Thresholds**: one column per family from about 16rem each, using subgrid so that values and chips align; chips as in D2, with "Z2" muted before the bounds.
- **Athlete**: table `athlete_profile` (`id` 1, `birth_date`, `sex`), migration `0024`, `GET/PUT /athlete-profile`. The date is a native date input: the app's own picker is built for months, not for decades. Sex is a clearable `Segmented`. Saved on change. Not part of the MCP training context: nothing there needs it.
- **Calendar, Claude**: `CopyField` puts the text in a `--surface-2` field without a border, one line that scrolls inside, with an icon button at its end that confirms with a check mark.

### D8. Stats
The group choice is an `OptionPicker` while the card is narrower than 700 px, else `Segmented`. Two rows of a toggle were the alternative; with 8 options they are taller than the first table row on a phone. `WeeklyVolume` measures its width and labels every n-th bar, `n = ceil(bars * label width / width)`, counted from the newest, replacing the fixed rule for more than 26 bars.

### D9. Smaller items
- Dashboard ranges are 28, 91 and 365 days; the load-ahead logic does not depend on them.
- Weather: a map from the ten condition texts to eight line icons in `lib/ui/Icon.svelte` (the two rain and the two snow texts share one each).
- Health on a phone: the legend reserves its value width in the same line, not a second line.
- Planner below 1100 px: compact days have no minimum height for two tiles.

### D10. Review of the whole app
Group 7 measures instead of looking: a script opens every page, dialog and list at the three sizes with a demo database holding a year of data and long names, and reports page and element overflow, text boxes that intersect, targets under 44 px and controls under the navigation. Small fixes are made there; anything larger is reported to the user.

## Risks / Trade-offs

- [Equal row heights stretch a short card] -> pairs chosen by length; content stays at the top.
- [The rating table is for running; a cycling value often reads lower] -> Garmin uses the same table for both.
- [`display: grid` on table rows drops table semantics in Safari] -> explicit ARIA roles, checked in the component test.
- [A payload without threshold pace] -> no trend for the estimates.

## Migration Plan

One additive migration, `0024`. Back up, deploy, enter birth date and sex in Settings. Rollback: the former image with the backup.
