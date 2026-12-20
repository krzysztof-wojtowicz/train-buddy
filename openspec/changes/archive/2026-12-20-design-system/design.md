# Design

## Context

See proposal.md for the motivation and `specs/app-shell/spec.md` for the required behavior. Relevant current state:

- `src/lib/tokens.css` holds a flat token set (`--bg #0f1216`, `--surface`, `--border`, `--text`, `--text-muted`, `--accent #5aa9ff`, `--danger`, four `--chart-*`, spacing, type sizes, `--radius`). `tokens.test.ts` parses hex values from the file and checks contrast, so every color token must stay a literal 6-digit hex.
- Buttons are styled per page: `.primary` in activity detail, planner and `WorkoutForm`; `.danger` and `.error` in `WorkoutForm`; `.pick` (RPE 1-10, feel 1-5, clicking the selected value clears it) and `.link` (reset sport) in activity detail; `.ranges button` on the dashboard; a bare `button` rule in settings; `.add` in the planner. `.error` is defined in four files; "Saved" uses `.muted`.
- Charts: `FitnessChart`, `WellnessChart` and `StreamCharts` (uPlot 1.6) each build their own options with a `--border` grid. Wellness shows points only for isolated values. Stream charts share one cursor via `uPlot.sync('activity')`. `chart-scales.ts` holds pure axis helpers.
- `+layout.svelte` renders the nav from a `links` array: bottom bar below 768 px, sidebar above.
- The service worker caches every same-origin GET it serves, so bundled font files are cached for offline use like any other asset.

## Goals / Non-Goals

**Goals:**
- One place for each visual decision: colors and type in `tokens.css`, controls in `src/lib/ui/`, chart look in one helper.
- No page keeps its own button, toggle or message CSS after this change.

**Non-Goals:**
- A general component library: only the components that existing screens already need.
- Theming or light mode, motion and transitions beyond simple hover color changes.
- Redesigning page layouts (dashboard tiles, weeks view): that is `dashboard-tiles`.

## Decisions

### D1. Palette "Coral + Steel" in `tokens.css`
Color tokens (all literal hex):

| Token | Value | Role |
|---|---|---|
| `--bg` | `#0c0a0a` | page background |
| `--surface` | `#161313` | cards, sidebar active row base |
| `--surface-2` | `#201b1b` | raised elements: secondary buttons, toggle track, active nav item |
| `--border` | `#2e2727` | dividers, field borders |
| `--text` | `#efe9e7` | body text |
| `--muted` | `#a0958f` | secondary text, axis labels |
| `--primary` | `#ff9479` | main action, active state, links, focus ring |
| `--on-primary` | `#2a0d05` | text on primary |
| `--accent` | `#7fa8e0` | secondary highlight |
| `--success` | `#7fcf9c` | success messages, positive deltas |
| `--danger` | `#ff6b81` | errors, destructive actions |
| `--warning` | `#eec46e` | warnings |
| `--chart-1..6` | `#ff9479 #7fa8e0 #7fcf9c #c9a0f0 #e8c36a #68c4c4` | series colors in order |

Measured contrast: every text color is at least 5.8:1 on `--bg`, `--surface` and `--surface-2`; `--on-primary` on `--primary` is 8.4:1; every chart color is at least 6.9:1.

Chart role tokens repeat the series hex (the contrast test reads literal hex, so no `var()` aliases): fitness `#7fa8e0` (steel), fatigue `#ff9479` (coral), form `#7fcf9c`, load `#a0958f` at reduced opacity in the chart. Fitness is steel rather than coral so the coral of the main action stays reserved for interaction.

Sport family tokens (`--sport-<family>`), repeating chart hex: ride coral, run steel, swim teal `#68c4c4`, gym lavender `#c9a0f0`, racket gold `#e8c36a`, target green `#7fcf9c`, other `--muted`. They are defined now because they are part of the palette contract (spec: Dark theme); first used by `dashboard-tiles`.

Renames: `--accent` -> `--primary`, `--text-muted` -> `--muted`; `--accent` is then reused for steel blue. All usages are migrated in the same task, so there is no compatibility alias. Also added: `--radius-sm 6px` (toggle items), `--radius 8px` (controls), `--radius-lg 12px` (cards), and `--bg` in `<meta name="theme-color">` and the manifest.
*Alternatives:* keep `--accent` as the primary name (fewer edits, but then the second color has no clear name); generate shades with `color-mix()` (the contrast test could not check them).

### D2. Fonts via Fontsource variable packages
`@fontsource-variable/space-grotesk` and `@fontsource-variable/jetbrains-mono`, imported once in `+layout.svelte`. Vite emits the woff2 files into the build, so they are served from the app's origin and cached by the service worker. Tokens: `--font-sans: 'Space Grotesk Variable', system-ui, sans-serif`, `--font-mono: 'JetBrains Mono Variable', ui-monospace, monospace`.
Numbers: a global `.num` class (`font-family: var(--font-mono); font-variant-numeric: tabular-nums`). Markup puts only the number inside `.num` and the unit outside, e.g. `<span class="num">42.18</span> km`. The existing formatters in `locale.ts` return "42.18 km" strings; a `<Num value={formatDistance(m)} />` component keeps them unchanged: it splits the formatted string with a number regex, puts every number (including a leading minus) in `.num`, leaves units and separators outside, and turns spaces into non-breaking ones. Applied to dashboard values, activity list and detail values, planner totals and chart axis labels (uPlot axis `font` option).
Space Grotesk has no italic; the UI does not use italics.
*Alternatives:* Google Fonts CDN (breaks offline and leaks requests outside the tailnet); copying woff2 files into `static/` by hand (same result, manual updates).

### D3. Components in `src/lib/ui/`
- `Button.svelte`: props `variant: 'primary' | 'secondary' | 'ghost' | 'danger'` (default `secondary`), `type` (default `button`), `disabled`, `onclick`, children, plus rest props passed to `<button>` (`title`, `aria-*`). Shared base: height 32 px, padding 0 14 px, `--radius`, font 500 / `--text-sm`, no border. Primary: `--primary` background, `--on-primary` text, hover `brightness(1.08)`. Secondary: `--surface-2`, hover `--border`. Ghost: transparent, `--muted`, hover `--text` on `--surface-2`. Danger: `color-mix(in srgb, var(--danger) 14%, transparent)` background, `--danger` text, so it never reads as a primary action. Disabled: `opacity: .5; cursor: not-allowed` (the native `disabled` attribute blocks clicks). Focus: `outline: 2px solid var(--primary); outline-offset: 2px` on `:focus-visible`.
- `Segmented.svelte`: props `options: { value: T; label: string; title?: string }[]`, `value: T | null` (bindable), `clearable = false`, `label` (accessible group name). Renders a `role="group"` track (`--surface-2`, radius `--radius`, padding 2 px) with one `<button aria-pressed>` per option; the selected one gets `--surface` background and `--text`. With `clearable`, clicking the selected option sets `null` (RPE, feel). Used for dashboard ranges, RPE and feel.
- `Icon.svelte`: prop `name: 'dashboard' | 'activities' | 'planner' | 'settings'`; inline 24x24 SVG, `stroke="currentColor"`, stroke width 1.8, round caps, `aria-hidden="true"`, 16 px. Paths are drawn in-house (gear for settings, no icon package). New icons are added to the same map when needed.
- `Message.svelte`: props `kind: 'success' | 'error' | 'warning'`, children. `role="alert"` for error, `role="status"` otherwise. Style: `--text-sm`, padding 6 px 10 px, `--radius`, 12 % tinted background of the kind color, kind color text, a 6 px dot before the text. Replaces every `.error` paragraph and the "Saved" span. The offline indicator keeps its own position but uses the warning colors.
*Alternatives:* global `.btn` classes in `tokens.css` (no prop typing, easy to drift again); one generic `Toggle` for checkboxes too (none exist yet).

### D4. Base element styles in `tokens.css`
`input`, `select`, `textarea`: height 32 px (textarea auto), `--surface` background, 1 px `--border`, `--radius`, `--text`, `font: inherit`; `:focus-visible` uses the same primary outline as buttons. `a` uses `--primary`. Body uses `--font-sans`. Headings: weight 600, letter-spacing -0.01em. These are element selectors, so no markup changes are needed for fields.

### D5. Navigation
`links` gains an `icon` key; each `<a>` renders `<Icon name=... />` and the label. Sidebar (>= 768 px): wordmark `train<span>_</span>buddy` in `--font-sans` 600 with the underscore in `--primary`, then the links: 8 px radius rows, `--muted`, active row `--surface-2` with `--text` and a `--primary` icon. Bottom bar (< 768 px): icon above a small label, active in `--primary`; no wordmark (spec requires it on desktop only). The `aria-current` logic is unchanged.

### D6. Chart style helper `src/lib/chart-style.ts`
Exports the shared uPlot pieces used by all three charts:
- `axis(extra)`: `{ stroke: muted, grid: { show: false }, ticks: { show: false }, font: '11px <mono>' , ...extra }`.
- `line(color, extra)`: `{ stroke: color, width: 1.8, paths: uPlot.paths.spline!(), points: { show: false }, ...extra }`.
- `cursor(extra)`: `{ y: false, drag: { x: false, y: false }, points: { size: 7, width: 2, stroke: surface, fill: (u, i) => series color }, ...extra }`; `x` stays on, so only the vertical line shows. The vertical line color comes from CSS (`.u-cursor-x { border-color: var(--muted) }` in `tokens.css`, dashed off).
Wellness keeps `points: { show: true, size: 5, filter: isolated }` for single values (spline draws nothing for a one-point segment). Load stays bars at reduced opacity. Stream charts keep `sync`. Each chart still reads tokens through its existing `token()` lookup.
Tests stay pure: `chart-style.test.ts` checks the options objects (no grid, no points, spline paths, `cursor.y === false`), which is where the spec scenarios for chart style map.
*Alternatives:* switching chart library (no benefit, uPlot has spline and cursor options); a wrapper `<Chart>` component (the three charts differ in sync, bars and sizing; shared options are enough).

### D7. Migration of screens
Each screen swaps its local controls for the components and deletes its local CSS for them:

| Screen | Before | After |
|---|---|---|
| Dashboard | `.ranges button`, `role=alert` p | `Segmented` ranges, `Message` |
| Activity detail | `.pick` x15, `.link`, `.primary`, `.muted` saved, `.error` | `Segmented clearable` (RPE, feel), ghost `Button` (reset), primary `Button` (Save), `Message` |
| Planner | `.primary` (Push), `.add`, `.error` | primary `Button`, ghost `Button` (Add), `Message` |
| Workout form | `.primary`, `.danger`, `.error` | primary / danger / secondary `Button`, `Message` |
| Settings | bare `button`, `.error` | secondary `Button`, `Message` |
| Activities list | `.error` | `Message` |

Planner workout cards (`.open`) stay plain clickable cards.
Tests that query buttons by role and name keep working because the components render native `<button>` elements with the same text.

## Risks / Trade-offs

- [Coral primary sits close to the red danger color] -> danger is only ever a tinted background with danger text, never a filled button, and danger is pinker (`#ff6b81`) than the orange coral.
- [Fitness line no longer uses the primary color] -> intentional (D1); the chart legend names the series.
- [Renaming `--accent` silently changes meaning in any missed usage] -> the migration task ends with `grep -rn "text-muted\|var(--accent)" src` reviewed by hand; every remaining `--accent` must mean steel blue.
- [Variable fonts add ~60-90 KB to the first load] -> loaded once, cached by the service worker; latin and latin-ext subsets only (Polish activity names).
- [Smoothing could invent peaks in stream charts (power, HR)] -> uPlot's spline is monotone cubic, so it never overshoots between samples; on multi-hour 1 s streams the extra path cost is checked by hovering a long real activity during the verify step.
