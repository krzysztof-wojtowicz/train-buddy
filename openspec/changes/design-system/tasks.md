# Tasks

## 1. Palette, fonts and base styles (spec: app-shell / Dark theme, Typography, Shared form fields)

- [x] 1.1 Replace the color tokens in `src/lib/tokens.css` with the "Coral + Steel" palette, chart role tokens, `--chart-1..6`, `--sport-<family>` and `--radius-sm/--radius/--radius-lg` (design D1). Rename `--accent` -> `--primary` and `--text-muted` -> `--muted` in every file under `src/` in the same step, then reuse `--accent` for steel blue. Update `<meta name="theme-color">` and `static/manifest.webmanifest` to `#0c0a0a`. Verify with `tokens.test.ts` tests named after Contrast, Semantic colors are readable (muted, primary, accent, success, danger, warning on `--bg`, `--surface` and `--surface-2`, 4.5:1), Primary button label is readable (`--on-primary` on `--primary`), Chart and sport colors are distinguishable from the background (3:1 on the same three backgrounds), Default appearance (existing test kept), and by reviewing `grep -rn "text-muted\|var(--accent)" src` (every remaining `--accent` means steel blue)
- [x] 1.2 Add `@fontsource-variable/space-grotesk` and `@fontsource-variable/jetbrains-mono`, import them in `+layout.svelte`, add `--font-sans` / `--font-mono`, the global `.num` class and base styles for `body`, headings, `a`, `input`, `select`, `textarea` with the shared `:focus-visible` outline (design D2, D4). Verify with vitest: Fonts work offline (the layout imports both Fontsource packages, and no CSS file under `src/` nor the built `build/` CSS references an `http(s)://` font URL), `.num` sets the mono font and `tabular-nums`; `npm run build` succeeds and the build output contains the woff2 files. Focused field is `manual: app-shell / Shared form fields / Focused field`, checked in 6.2

## 2. Shared components (spec: app-shell / Shared buttons, Shared single-choice toggle, Status messages, Typography)

- [x] 2.1 Implement `src/lib/ui/Button.svelte` (design D3). Verify with vitest component tests: each variant renders a native `<button>` carrying its variant (class or `data-variant`), default `type="button"`, rest props reach the element, Disabled button (disabled attribute set, click handler not called)
- [x] 2.2 Implement `src/lib/ui/Segmented.svelte` with `clearable` (design D3). Verify with vitest component tests: Pick a chart range (selected option `aria-pressed="true"`, others `false`, the group has an accessible name), clicking the selected option keeps it when not clearable and clears it to `null` when clearable
- [x] 2.3 Implement `src/lib/ui/Message.svelte` and `src/lib/ui/Icon.svelte` (design D3). Verify with vitest component tests: error renders `role="alert"`, success and warning render `role="status"`, each kind carries its kind class; every icon name renders an `<svg aria-hidden="true">` and `settings` is the gear
- [x] 2.4 Add `src/lib/ui/Num.svelte` (design D2). Verify with Num tests for "42.18 km", "1:32:05", "4:49 /km", "218 W", "-7" and "1 h 24 min": every number inside `.num`, units outside it
- [x] 2.5 Update `docs/engineering.md` Frontend section: controls come from `src/lib/ui/` (no page-local button, toggle or message CSS), numbers use `Num` / `.num`. Verify by reading the section

## 3. Navigation (spec: app-shell / Top-level navigation)

- [x] 3.1 Add icons to the nav links and the `train_buddy` wordmark to the sidebar in `+layout.svelte`, restyle sidebar and bottom bar (design D5). Verify with vitest layout tests: Destinations have icons and labels (four links, each with an `aria-hidden` svg and its label, Settings shows the gear), the wordmark is rendered inside the navigation, Navigate between sections (existing active-link test stays green). Wordmark on desktop is `manual: app-shell / Top-level navigation / Wordmark on desktop`, checked in 6.2

## 4. Screen migration (spec: app-shell / Shared buttons, Shared single-choice toggle, Status messages, Typography)

- [x] 4.1 Dashboard: range buttons -> `Segmented`, range error -> `Message`, values -> `Num`; delete `.ranges` CSS (design D7). Verify with page tests: Pick a chart range (pressing "1y" marks it pressed and reloads the data), the error is an alert, existing dashboard tests stay green
- [x] 4.2 Activity detail: RPE and feel -> `Segmented clearable`, reset sport -> ghost `Button`, Save -> primary `Button`, "Saved" and "Could not save" -> `Message`, values -> `Num`; delete `.pick`, `.link`, `.primary`, `.error`, `.muted` button/message CSS. Verify with page tests: Error message, Success message, picking the selected RPE again clears it, Save is the primary variant, existing feedback tests stay green
- [x] 4.3 Planner and `WorkoutForm`: Push and Save -> primary, Add -> ghost, Delete -> danger, Cancel -> secondary, errors -> `Message`, totals -> `Num`; workout cards stay plain buttons; delete local `.primary`, `.danger`, `.add`, `.error` CSS. Verify with tests: Same look on every screen (Save in activity detail, Push in planner and Save in the form all carry the primary variant), Destructive action (Delete carries the danger variant), existing planner and form tests stay green
- [x] 4.4 Settings and Activities list: buttons -> `Button`, errors -> `Message`, list values -> `Num`. Verify with tests: Numbers align in columns (activities list renders distance and duration digits inside `.num` with units outside), existing tests stay green; then `grep -rnE "^\s*(button|\.primary|\.danger|\.error|\.pick|\.link|\.add|\.ranges)[ ,{]" src --include=*.svelte` lists only `src/lib/ui/` and the planner `.open` card

## 5. Chart style (spec: app-shell / Chart style)

- [ ] 5.1 Implement `src/lib/chart-style.ts` (`axis`, `line`, `cursor`) and the `.u-cursor-x` rule in `tokens.css` (design D6). Write the tests first. Verify with vitest: Idle chart (`line()` has spline paths and `points.show === false`, `axis()` has `grid.show === false` and `ticks.show === false`), Hover (`cursor().y === false`, `x` not disabled, cursor points enabled and filled with the series color)
- [ ] 5.2 Use the helpers in `FitnessChart`, `WellnessChart` and `StreamCharts`, keeping load bars, stream sync and wellness isolated-value points; axis labels use the mono font. Verify with vitest: Isolated value (wellness keeps `points.show` with the isolated filter), existing chart and stream tests stay green

## 6. Integration check

- [ ] 6.1 Run all frontend gates (`npm run check && npm run lint && npm run test -- --run`) and `npm run build`, and confirm the backend gates are unaffected. Verify with the command output
- [ ] 6.2 Visual check in a browser on real data, desktop and 390 px: every screen uses the new palette and fonts, Wordmark on desktop, Phone viewport (bottom bar with icons, no horizontal scroll), Focused field (comment field and workout name share the primary focus ring), hover on fitness, wellness and a long stream chart shows only the vertical line and dots and stays smooth, offline reload still renders the fonts. Verify by listing each manual scenario as checked in the group report
