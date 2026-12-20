# Proposal

## Why

Every screen styles its own controls: `.primary` is defined three times, buttons, toggles and error messages look different per page, the palette has no success or warning colors, and charts carry grids and point markers that make them noisy. Before more screens are added (dashboard tiles, planner work), the UI needs one consistent, minimal design system that every screen reuses.

## What Changes

- New dark palette "Coral + Steel": deeper background, a layered surface scale, coral primary, steel blue accent, matching success / danger / warning colors, six chart colors and per-sport colors. All defined as tokens in `tokens.css`.
- New typography: Space Grotesk for text, JetBrains Mono for numbers (tabular, with units in the text font). Both fonts are self-hosted so the app keeps working offline.
- Shared UI components used by every screen: `Button` (primary, secondary, ghost, danger), `Segmented` (single-choice toggle such as chart ranges or feel/RPE), `Icon` (inline SVG) and one style for status messages (success, error, warning). Page-local button and message styles are removed.
- Navigation: the sidebar shows a `train_buddy` text wordmark on top, and every destination gets an icon (dashboard, activities, planner, a gear for settings). The mobile bottom bar shows the same icons.
- Charts (dashboard fitness and wellness charts, activity stream charts): no background grid, no point markers, smoothed lines, and a vertical-only cursor line with a dot on each series at the hovered position.
- **BREAKING (internal)**: token names change (`--accent` becomes `--primary`, `--accent` is reused for steel blue, `--text-muted` becomes `--muted`). All usages are migrated in this change.

Out of scope: logo and favicon (unchanged), dashboard tiles and the weekly view with sport colors (follow-up change `dashboard-tiles`), light theme.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: the Dark theme requirement now defines the palette roles, typography and contrast rules; new requirements for shared controls, status messages and chart style; Top-level navigation gains the wordmark and icons.

## Impact

- Frontend only: `src/lib/tokens.css` and `tokens.test.ts`, new `src/lib/ui/` components, `+layout.svelte`, every route and component that renders buttons, toggles or messages (dashboard, activities, activity detail, planner, settings, `WorkoutForm`), and the three uPlot charts.
- New dependencies: `@fontsource-variable/space-grotesk`, `@fontsource-variable/jetbrains-mono` (font files bundled by Vite, no CDN).
- No backend or API changes.
