# Tasks

Each group is one implementer run on the model named in its heading. Read only the design decisions and spec requirements it names, and `docs/design.md` before any UI work. Existing tests that assert replaced behaviour are updated in the same group. Layout scenarios are `manual`, measured in the group that builds them and again in group 7. Browser checks use a throwaway demo database and an own server, as described in the tasks of `mobile-foundations`. Run after `simplify-steps-and-check-in`, on a branch from it.

| Wave | Groups | Why |
|---|---|---|
| 1 | 1, 2, 3 | activity page; tiles; backend of performance and profile |
| 2 | 4, 5, 6 | gauge and Health need 3; Settings needs 3; Stats and Planner stand alone |
| 3 | 7 | review of everything |

Running all groups in numeric order is always correct.

## 1. Activity page (implementer: sonnet, reviewer: opus) (D1, D2, D3)

- [x] 1.1 Order chart, laps, zones and the two-column rule by content width; the loading placeholder follows. Tests: activity-analysis / Laps under the chart, Zones beside wider laps. Verify with `routes/activities/[id]` tests
- [x] 1.2 `LapsTable`: one or two lines by card width, new chips, plan steps too, table roles kept. Tests: activity-analysis / Lap rows fit their card, Segment type chips, Plan steps on a phone. Verify with `LapsTable` tests
- [x] 1.3 `ZoneBars` without overlaps from 260 px. Tests: activity-analysis / Lap rows fit their card (Narrow zone card). Verify by measuring text boxes at card widths 260, 320, 370, 480 and 700 px, numbers listed here
  - Measured (heart-rate, power, pace zones with "1:02:05"), card width: 260 px heart-rate and power fit, pace bounds run 4 px past the card (outside the 320 px requirement); 320, 370, 480, 700 px no overlap, cut, wrap or overflow. Lap table at 320, 370, 480, 578, 580, 700, 704, 710, 900 px: fits; 370 px two lines a lap, 700 px one. The plan table has one line per step from 42rem (long pace targets need it).
- [x] 1.4 A map that throws on creation counts as failed. Tests: activity-log / Detail shown with its map (Map cannot start). Verify with FE gates

## 2. Activity tiles, goals, weather icons, ranges (implementer: sonnet, reviewer: sonnet) (D4, D9)

- [x] 2.1 One tile layout for Last activity and Activities, RPE and feel on Activities, `TileSkeleton` in the same shape. Tests: activity-log / Activity tiles, Activity values stay whole; dashboard / Last activity card, Activity card layout. Verify with FE gates
- [x] 2.2 "Hide finished (n)". Tests: goals / Finished goals. Verify with `GoalsCard` tests
- [x] 2.3 Weather icons. Tests: daily-briefing / Today's weather, every condition of `domain/weather.py` has an icon. Verify with `routes/today` tests
- [x] 2.4 Range "4 weeks". Tests: dashboard / Fitness chart, Animated range change. Verify with FE gates

## 3. Performance and athlete profile in the backend (implementer: sonnet, reviewer: opus) (D6, D7)

- [x] 3.1 Migration `0024`, `athlete_profile`, its API; `app/db/README.md` lists the table as user data. Tests: settings / Athlete profile (all, and that the training context holds neither value). Verify with BE gates
- [x] 3.2 Ratings, test first: every limit of the table in D6, one step below it, ages 19, 20, 29, 30, 79, 80 and a birthday. Tests: health / VO2 max rating. Verify with the domain tests
- [x] 3.3 Earlier values and the new fields in `GET /performance`. Tests: health / Performance API (all). Verify with BE gates

## 4. Gauges and Health (implementer: sonnet, reviewer: sonnet) (D5, D6, D9)

- [x] 4.1 `lib/ui/Gauge.svelte` with both modes and the rating tokens. Tests: readiness / Readiness gauge; health / VO2 max gauge. Verify with its test file
- [x] 4.2 Recovery card and Today use it. Tests: dashboard / Recovery card; daily-briefing / Today screen (still green). Verify with FE gates
- [x] 4.3 Performance card with gauges, trends and the link to Settings. Tests: health / Performance card, Performance trends. Verify with FE gates
- [x] 4.4 No empty strip in the Health cards. Tests: health / Health cards without empty strips. Verify at 402 px, numbers listed here
  - At 402x874, no day picked: headline to chart 8 px, chart to legend 0 px, 17 px under the legend (card padding) on all five cards; legend 27 px (one row), Sleep 54 px (two rows of names, none blank). Card heights: HRV and Resting HR 300, Sleep 367, Steps and Floors 279. Picking a day changes none of these; the date shows in the card's top right corner. 874x402 gives the same with Sleep on one row (340).
- [x] 4.5 `docs/design.md`: gauge, chip and tile rules. Verify: it agrees with D2, D4 and D5

## 5. Settings (implementer: sonnet, reviewer: sonnet) (D7)

- [x] 5.1 Grid of rows. Tests: settings / Settings layout. Verify with `routes/settings` tests
- [x] 5.2 Sync card by source, Athlete card. Tests: intervals-sync / Settings screen shows sync; garmin-sync / Garmin status in Settings; settings / Athlete card. Verify with FE gates
- [x] 5.3 Thresholds in aligned columns with the new chips. Tests: settings / Thresholds card. Verify with FE gates
- [x] 5.4 Calendar and Claude cards with the new `CopyField`. Tests: settings / Connection cards, Claude card; calendar-feed / Calendar card (still green). Verify with FE gates
- [x] 5.5 Measure Settings at the three sizes: equal heights and edges in each row, no overflow. Verify: numbers listed here
  - `measure/g5.mjs`, width x height in px. 402x874 (content 370, one column, 370 wide): Sync 325, notes 308, Thresholds 707, Athlete 168, Weather 185, Calendar 248, Claude 300; 360x780 (content 328): one column, Thresholds 950 with one chip per row. 874x402 (content 778, rows of 377 + 377): 308 | 308, Thresholds 778x503, 185 | 185, 300 | 300. 1512x982 (content 1401, 689 + 689): 308 | 308, Thresholds 1401x299, 168 | 168, 258 | 258. 1280x800 (content 1169, 573 + 573): the same heights. Three family columns at 1280 and 1512, values and chips on the same y; copy fields 44 px high, 64 px under the title in both cards; no page or card overflow, no cut chip, at any size.

## 6. Stats and Planner (implementer: sonnet, reviewer: sonnet) (D8, D9)

- [x] 6.1 Group choice as an option list in a narrow card. Tests: stats / Weekly table. Verify with `WeeklyTable` tests
- [x] 6.2 Volume labels by measured width. Tests: stats / Weekly volume chart, with the label step as a pure function. Verify with FE gates
- [x] 6.3 Compact days without empty space below 1100 px, placeholder included. Tests: planner / Week list on a phone, Compact weeks. Verify with FE gates
  - Measured, compact days at 360, 402 and 874 px: 34 px high (one line, empty or with tiles), placeholder 34 px; at 1512 px 92 px, placeholder 92 px.

## 7. Review of the whole app and final check (implementer: sonnet, reviewer: opus) (D10)

- [x] 7.1 The measuring script of D10, kept outside the repository, on every page, dialog and option list at 402x874, 874x402 and 1512x982. Tests: app-shell / Reference devices. Verify: findings are listed here, small ones fixed, larger ones reported
  - `measure/g7r.mjs` (`SEED=seed7.py`): every page, dialog, option list and menu at 402x874, 874x402, 1512x982 and 360x780, with a year of data, long names, events, templates, goals, sync errors, a long town name; safe-area insets with the offline badge; tile placeholders. Ends PASS: no page or dialog sideways scroll, no overlapping or cut text, nothing under the navigation or an inset, no 1-5 scale or value broken over lines.
  - Fixed: check-in scales (the 1-5 toggle wrapped at 360 px, one label dropped its scale at 402 px; now all labels sit above their scale below 25rem); offline badge ignored the top and right safe areas; the last-sync time broke inside "AM" at 402 px; "RPE and feel not set" added a line to the Last activity card; tile placeholders were 4-8 px off; moving a step moved the open editor to another step.
  - Fixed after review: steps replaced by a template threw on the next move (the open editor is now tracked by block id); the gauge pointer was cut at the end of its scale; primary buttons were 32 px on phones (now 44 px, dialog footers with them, and the planned workout footer fits one row at 402 px); the Dashboard pair labels sat 4 px apart. `g7r.mjs` now also fails on these, on a list that does not open, on placeholder heights and on SVG shapes outside their box, and audits Dashboard and Health at 1 year; output in `measure/g7r.out`.
  - Left under 44 px by design, since the spec asks for 44 px on primary targets only: segmented toggles, fields and pickers, secondary buttons outside dialog footers, workout step rows, Planner day labels, compact workout tiles and the target stepper (24-38 px).
  - Left as is: "Step type", "Target kind" (up to 402 px) and RPE 1-10 (360 px) toggles wrap by design; the Today placeholder cannot know that the loaded state will add "Nothing planned" and a labelled next workout; on the desktop the Health cards keep space under the legend (the requirement is for phones).
  - Old scripts: `measure.mjs`, `g7.mjs`, `g7b.mjs` used the removed "Steady" step type and were updated.
- [x] 7.2 Look at a screenshot of every page at the three sizes against `docs/design.md`. Verify: the remarks and what was done are listed here
  - Screenshots of every page at the three sizes (and the dialogs at 360 px), in `measure/shots7/`. Rules 2, 14, 15 and 16 of `docs/design.md` agree with the code; no text change. The only remarks are those listed under 7.1; Steps and Floors were empty in the demo data, so their charts were not looked at with values.
- [x] 7.3 All gates of CLAUDE.md and `openspec validate responsive-polish --strict`. Verify: all pass after the last edit
  - All gates pass (1103 backend and 1363 frontend tests); `openspec validate` valid; `g2`, `g4`, `measure` and `g7r` pass after the review fixes; `g1`, `g5`, `g6`, `g6b`, `g7b` passed before them, as did `g7` with no BAD line (it now stops a sweep when a picked value removes a later list, as on Stats).
- [ ] 7.4 **User**: enter birth date and sex in Settings; on the iPhone read the laps of a run with the phone on its side; compare the VO2 max rating with Garmin Connect; open Settings and Stats at one year. Report what is wrong as fix items

## Workflow follow-up

- Archive the three changes in order: `mobile-foundations`, `simplify-steps-and-check-in`, `responsive-polish`.

## 8. Feedback after the first use on an iPhone (D2, D5, D7)

- [x] 8.1 `Segmented`: one row, or two equal rows, in Safari too (it left the flex basis out of the width of the toggle, so each one wrapped). Tests: app-shell / Toggle fits its container; measured in WebKit and Chromium at 360, 402, 874 and 1512 px
- [x] 8.2 Recovery and Performance side by side, headers of Dashboard, Stats and Health on a phone. Tests: dashboard / Recovery card, Fitness chart; health / Performance card
- [x] 8.3 Edit mode in the shared dialog. Tests: activity-log / Edit mode on the detail screen
- [x] 8.4 Own date picker for the birth date, no scrollbar in copy fields, town search only without a town, weather above the check-in, heatmap only scrolls. Tests: settings / Athlete card; daily-briefing / Weather place, Today screen; stats / Heatmap on a touch screen
- [ ] 8.5 **User**: the same on the iPhone
