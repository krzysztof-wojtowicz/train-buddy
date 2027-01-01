# Design

## Context

- `garmin_day` holds `vo2max_run` and `vo2max_ride` per day, both from Garmin's API (decimals) and from the export (whole numbers). intervals.icu's value is only in `wellness_daily.raw_json` (`vo2max`).
- `GET /performance` picks one source for the newest value. The Performance card loads by itself and does not depend on the page range.
- Health charts have one row per calendar day, and an empty day is a gap. With readings on about a third of the days that would break the line almost everywhere.
- uPlot breaks a line at `null`, unless the series refines the gaps itself. It passes over `undefined`, but then its cursor shows the nearest other value, here a cycling reading months away.
- The shared date axis has steps up to one year. uPlot needs 50 px per label, so seven years on a phone (about 41 px a year) would get no labels at all.

## Goals / Non-Goals

**Goals:** the whole history in one request and one chart, with the look and lifecycle of the other Health charts.

**Non-Goals:** a general chart for sparse series; changing how the current value or its rating is chosen.

## Decisions

**D1. `GET /performance/vo2max` returns everything.** `{run: [{date, value}], ride: [{date, value}]}`, no range parameter: one row per day with a reading, about 900 today. The card loads it once and filters on the client, so its toggle needs no request. Alternatives: raising the 366-day limit of `/wellness/series` would load seven years of all health data; putting the history into `/performance` would load it for every user of the gauge.

**D2. Source per day.** intervals.icu's value is read with SQL `json_extract` for days without a Garmin one, not by parsing every payload in Python. The gauge keeps its rule of one source, so that its 14-day change never compares two sources.

**D3. One row per day with a reading of either sport.** The other sport is `null` on that day and shows a dash; the cursor always lands on a real reading. Alternative: one row per calendar day makes most positions of the cursor empty.

**D4. Gaps by time, not by empty rows.** The series' `gaps` option of uPlot replaces the breaks at `null` with those between readings of the same sport more than 90 days apart; the points filter shows readings alone between two such breaks. Both use one pure function in `chart-scales.ts`, which can be tested without a canvas. 90 days is `VO2MAX_DAYS`, after which the gauge drops a value.

**D5. New components `Vo2maxHistory.svelte`** (card and toggle) **and `Vo2maxChart.svelte`** (chart), placed after `PerformanceCard` on Health. It uses the shared `Segmented` toggle, `presetRange`, `axis`, `dateAxis`, `line`, `cursor`, `touch` and `zoomTo`, and the colors `--sport-run` and `--sport-ride`. `WellnessChart` stays as it is: it draws one daily series with an average and a band. Series without a reading in the range are left out, which rebuilds the plot; otherwise a range change zooms.

**D6. The y axis fits the readings** (`paddedRange`), not zero. Values show at most one decimal, so older whole numbers do not look more exact than they are.

**D7. The shared date axis gets a two-year step (730 days).** Other charts show at most about a year and keep their steps. Half-year steps may never land on January, the only month labelled with its year so far, so the first label of each new year names it.

## Risks / Trade-offs

- [The estimates of 2020 and 2021 swing by several points from day to day] → shown as reported. Smoothing can come later if the chart is hard to read.
- [Where export and API meet, whole numbers turn into decimals] → a step of under one point.
- [Running and cycling estimates are not comparable] → separate lines with a legend, no combined value.
- ["Last month" may hold few cycling readings or none] → that sport has no line, or a dot for one reading.
- [The first reading in the range is not joined to the one before it] → accepted; at most 90 days at the left edge.
