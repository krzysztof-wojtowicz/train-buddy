# Tasks

Each group is one implementer run on the model named in its heading. Read only the design decisions and spec requirements it names, and `docs/design.md` (from group 1) before any UI work. Existing tests that assert replaced behaviour are updated in the same group with their `spec:` references renamed; never left failing or deleted without a replacement. "FE gates" / "BE gates" are those in CLAUDE.md.

Waves (groups of one wave may run in parallel worktrees: they overlap at most in additions to `lib/api.ts` and `tokens.css`; merge a wave before the next):

| Wave | Groups |
|---|---|
| 1 | 1 |
| 2 | 2, 3, 4, 5 |
| 3 | 6, 7, 8 |
| 4 | 9, then 10, then 11 |
| 5 | 13, then 12 |

The user runs task 9.1 (needs the Garmin key) and 8.3 (needs an iPhone). 9.1 can be done as soon as its script exists.

## 1. Look, transitions, navigation (implementer: sonnet, reviewer: sonnet) (D1, D2, D3)

- [x] 1.1 `docs/design.md` with the rules of D1, linked from the Frontend section of `docs/engineering.md`, whose backdrop exception now covers every page. Verify: both files read consistently
- [x] 1.2 Backdrop from `routes/+page.svelte` to `+layout.svelte`, one hue family, grain, global `--card-bg`; dialogs, popovers and phone navigation opaque. Tests: app-shell / Animated backdrop on every page (Contrast in `lib/tokens.test.ts`, the others in `routes/layout.test.ts`), Shared cards. Verify with those files
- [x] 1.3 Page crossfade with `onNavigate`. Tests with a stubbed `startViewTransition`: app-shell / Smooth page change (all). Verify with `routes/layout.test.ts`
- [x] 1.4 Menu button icon and name in `lib/Nav.svelte`. Tests: app-shell / Menu button shows the open page (all). Verify with FE gates

## 2. Ranges and athlete notes (implementer: haiku, reviewer: sonnet)

- [x] 2.1 Presets 7 days (default), 90 days, 1 year in `lib/stats.ts` and `routes/health/+page.svelte`. Tests: stats / Stats screen range, Smooth range change of the Stats sections; health / Health screen range, Smooth range change on Health. Verify with `routes/stats` and `routes/health` tests
- [x] 2.2 `NotesCard`: remove the help line, "Notes for agents" muted at the right of the title, still the field's description. Tests: athlete-notes / Notes card. Verify with FE gates

## 3. Planner tiles and past workout preview (implementer: sonnet, reviewer: sonnet)

- [x] 3.1 Load on the second line for week tiles through an option of `ActivityMeta`; the Activities list and Last activity stay. Tests: planner / Activity tiles in the week. Verify with `lib/ui/WeekActivityTile.test.ts`
- [x] 3.2 Read-only view of `WorkoutForm` as its own component: header, status, figures, `WorkoutProfile`, step blocks, note. Tests: workout-editor / Preview of a past workout (both), Past workouts read-only. Verify with `routes/planner/form.test.ts`, then FE gates

## 4. Winter sports (implementer: haiku, reviewer: sonnet) (D13)

- [x] 4.1 Migration `0020` after the pattern of `0010`: sports, mappings, guarded move from automatic `other`. Tests: sport-catalog / Winter sports / Read the catalog, Winter sport mappings (both). Built-in sport catalog. Verify with a migration test
- [x] 4.2 `group_of`, heart-rate thresholds and load for the family, and the type used by the push. Tests: Winter sports / Plan a ski session. Verify with BE gates
- [x] 4.3 Frontend: family, group, `--sport-winter`, two icons in the line style of `sport-icons.ts`, filter. Tests: dashboard / Week sport groups / Winter sports, sport-catalog / Winter sports / Filter by family, token contrast. Verify with FE gates

## 5. Activity page (implementer: sonnet, reviewer: opus) (D11)

- [x] 5.1 One reveal gate and a skeleton that matches the page at every width. Tests: activity-log / Detail shown with its map (all), app-shell / Skeleton placeholders / Charts load after the detail. Verify with `routes/activities/[id]` tests
- [x] 5.2 Column widths, phone layout, plan table up to 480 px. Tests: activity-analysis / Plan steps on a phone, Zones beside wider laps (DOM and CSS checks; both widths `manual` in 12.2). Verify with `page.test.ts`
- [x] 5.3 Summary hierarchy and page polish by `docs/design.md`. Tests: activity-log / Activity summary hierarchy (both). Verify with `page.test.ts`
- [x] 5.4 Quiet map credit. Test: activity-log / Quiet map credit
- [x] 5.5 Color ramp as a pure function in `lib/streams.ts`, test first (percentiles, gaps, fast is high for pace); then `line-gradient` and the picker in `ActivityMap`. Tests: activity-log / Track coloring (all), Map of the track. Verify with `lib/streams.test.ts` and the page tests
- [x] 5.6 Drawing of charts and track, once per activity, off under reduced motion. Tests: activity-log / Track draws itself, activity-analysis / Charts draw themselves (all). Verify with FE gates

## 6. Dashboard layout and goals (implementer: sonnet, reviewer: sonnet) (D4)

- [x] 6.1 `MonthCalendar`: keep content while loading, fixed dot lane. Tests: dashboard / Calendar keeps its size while loading (Next month: former cells stay until the answer; heights `manual` in 12.2). Verify with `routes/MonthCalendar.test.ts`
- [x] 6.2 Named grid areas, equal first row, chart height from its container, scrolling Goals card. Tests: dashboard / Equal column heights (structure; heights `manual`), Dashboard column layout (unchanged, still passing). Verify with `routes/page.test.ts`
- [x] 6.3 Pace goals for run only in `api/goals.py` and `mcp/write.py`. Tests: goals / Goal records, Pace goals are for running (both). Verify with BE gates
- [x] 6.4 Goal rows, "Show finished" button, dialog without family toggle and with the full-width status toggle. Tests: goals / Goal row layout, Goals card, Race goals, Finished goals, Status toggle spans the dialog, Equal goal rows. Verify with FE gates

## 7. Volume by day (implementer: sonnet, reviewer: sonnet) (D12)

- [x] 7.1 `GET /stats/days`. Tests: stats / Daily stats API (all). Verify with BE gates
- [x] 7.2 `WeeklyVolume` with day bars for ranges up to 7 days. Tests: stats / Volume by day for short ranges (both), Weekly volume chart. Verify with FE gates

## 8. Calendar feed and Claude card (implementer: sonnet, reviewer: opus) (D10)

- [x] 8.1 `domain/calendar_feed.py`, test first, and `GET /api/calendar.ics`. Tests: calendar-feed / Calendar feed, Stable calendar events (all). README: subscribing. Verify with BE gates
- [x] 8.2 Settings: Calendar and Claude cards in the new column order. Tests: calendar-feed / Calendar card, settings / Claude card, Settings layout without the Weather card, which 11.3 adds. Verify with FE gates
- [ ] 8.3 **User**: after a deploy, subscribe on an iPhone over Tailscale, move a workout and see it move after a refresh. Verify: result noted here. A failure does not block the other groups; it starts a CalDAV change

## 9. Garmin and performance (implementer: sonnet, reviewer: opus) (D5, D7)

- [x] 9.1 `scripts/record_garmin_fixtures.py` (token answer redacted, VO2 max, HRV; anonymized). **The user runs it** with the key in `backend/.env`; stop until the fixtures are in `tests/fixtures/garmin/`. Verify: fixtures present without a key, token or profile ID
- [x] 9.2 Setting, `integrations/garmin.py`. Tests: contract tests on the fixtures; garmin-sync / Garmin key from local configuration, Garmin access tokens (all). `.env.example` and README updated. Verify with `tests/contract`
- [x] 9.3 Migration `0021`, `GarminService` in the worker, Garmin in the sync status. Tests: garmin-sync / Daily Garmin metrics, Garmin failures stay isolated (all). Verify with BE gates
- [x] 9.4 `domain/performance.py`, test first, and `GET /performance`. Tests: health / Performance API (all)
- [x] 9.5 Performance card on Health, Garmin line in the Sync card. Tests: health / Performance card, garmin-sync / Garmin status in Settings. Verify with FE gates

## 10. Check-in, readiness, recovery (implementer: sonnet, reviewer: opus) (D6, D8)

- [x] 10.1 Migration `0022` (`check_in`, `place`) and the check-in API. Tests: check-in / Daily check-in record (all)
- [x] 10.2 Recovery summary: newest values, average sleep, HRV range helper. Tests: training-data / Newest and average recovery values, HRV range (all)
- [x] 10.3 `domain/readiness.py`, test first with the table of D6, and `GET /readiness`. Tests: readiness / all requirements
- [x] 10.4 Training context and guidance in `mcp/`. Tests: mcp-server / Daily state in the training context. Verify with BE gates
- [x] 10.5 Recovery card, and the HRV range on Health. Tests: dashboard / Readiness on the Recovery card, Recovery card, HRV status; health / Heart chart cards. Verify with FE gates

## 11. Today screen and weather (implementer: sonnet, reviewer: sonnet) (D8, D9)

- [x] 11.1 `integrations/open_meteo.py`, place search, place and forecast API with a cache. Tests with a mock transport: daily-briefing / Today's weather, Weather place. Verify with BE gates
- [x] 11.2 `/today` with readiness, workouts, check-in form and weather. Tests: daily-briefing / Today screen, Today's workouts, Today's weather; check-in / Check-in form, Check-in updates readiness (all)
- [x] 11.3 "Today" button on the Dashboard, Dashboard marked in the navigation, Weather card in Settings. Tests: dashboard / Open Today from the Dashboard, daily-briefing / Weather place, settings / Settings layout. README: Today. Verify with FE gates

## 13. User corrections (implementer: sonnet, reviewer: sonnet) (runs after 11, before 12)

- [x] 13.1 Remove the gradient backdrop (shapes, grain, animation) and the card transparency everywhere (D2): plain page background, opaque cards, no `--card-bg`. Supersedes 1.2. Update rule 7 of `docs/design.md` and the exception in `docs/engineering.md`; the tests of the removed backdrop scenarios go. Tests: app-shell / Shared cards. Verify with FE gates
- [x] 13.2 Preview of a past (skipped) workout in the planner: the repeat sign stands directly beside the number of repeats. Test: workout-editor / Preview of a past workout. Verify with `routes/planner/form.test.ts`
- [x] 13.3 Map credit: tiny, no shadow, collapses to an "i" button (D11). Tests: activity-log / Quiet map credit (both). Verify with FE gates

## 12. Design pass and final check (implementer: sonnet, reviewer: sonnet) (D1)

- [x] 12.1 Every page against `docs/design.md`: list the breaches per page, fix them. Tests: app-shell / Restrained visual style (both). Verify with FE gates
- [x] 12.2 All gates, then a browser at 1280, 800, 390 and 360 px without saving anything: no horizontal scroll on any page; equal heights and scrolling goals on the Dashboard; the calendar does not move over 6 month changes; one reveal and the drawing on the activity page; page changes with and without reduced motion. Verify: the checked `manual` scenarios are listed here
  - Checked 2026-12-27 in headless Chrome on a throwaway demo database (1280, 800, 390, 360 px; the Dashboard also at 1024 px):
  - no page scrolls sideways: Dashboard, Today, Planner, Activities, run, ride and yoga detail, Stats, Health, Settings
  - dashboard / Equal column heights: first row 427/427 px (1280) and 459/459 px (1024), goals end with the left column and scroll
  - dashboard / Calendar keeps its size while loading: one height over 7 month changes
  - activity-log / Detail shown with its map: one skeleton, one reveal; Quiet map credit: shown, then "i"
  - activity-analysis / Zones beside wider laps, Plan steps on a phone: widths
  - app-shell / Smooth page change: 180 ms crossfade, none under reduced motion
  - daily-briefing / Today screen / Phone, settings / Settings layout / Desktop columns
  - Not checked: the drawing of track and charts in motion (only before and after), a real touch device, dragging a workout over the navigation

## Workflow follow-up

- Archive with the openspec-archive-change skill, and update the Purpose lines of `settings`, `health` and `dashboard`.
- Next change: a morning web push that opens `/today`.
