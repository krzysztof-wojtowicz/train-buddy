# Proposal

## Why

The app is used mostly on an iPhone 18 Pro, and there its shared parts get in the way: dialogs change width and scroll the page behind them, option lists open under the navigation, charts ignore a dragging finger, and hover effects stick. These are causes shared by many screens, so they are fixed once, before the screens themselves are polished.

## What Changes

- **Dialogs**: one width that content cannot change; on a phone full width with a fixed header and footer and only the body scrolling. The page behind can be neither pressed nor scrolled. Opening a dialog or a popover puts focus on no field or button.
- **Option lists** (sport, options, week, zone, dates) share one layer above everything, never clipped by a dialog or covered by the navigation; on a phone they are bottom sheets.
- **Navigation on a phone** is a low bar attached to the bottom edge instead of a floating card.
- **Touch**: no hover effects on touch screens; every chart follows a dragging finger, while a vertical drag still scrolls the page.
- **Planner** opens with the active week at the top; earlier weeks appear only after "Load earlier weeks". Its placeholder has the shape of the real weeks. Switching the active week is one movement, and the header stops below the top edge.
- **Dashboard** header does not move while the page loads.
- **Workout dialog** is laid out for a phone.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: phone navigation, shared dialog, option lists, hover, touch on charts, placeholders
- `planner`: first week shown, loading earlier weeks, switching animation, placeholder
- `workout-editor`: workout dialog on a phone
- `dashboard`: steady header while loading, touch on the fitness chart
- `activity-log`: sport picker reachable on a phone
- `activity-analysis`: touch on the activity charts
- `stats`: touch on the volume chart and the heatmap

## Impact

- Frontend only: `lib/ui/Dialog.svelte`, `Segmented`, the five pickers in `lib/ui/`, `lib/chart-style.ts`, `lib/Nav.svelte`, `lib/anchor.ts`, `lib/tokens.css`, `routes/planner`, `routes/+page.svelte`, `lib/WorkoutForm.svelte`, `lib/StepBuilder.svelte`. No API, database or dependency change.
- First of three changes; `simplify-steps-and-check-in` and then `responsive-polish` build on it.
- Out of scope: step types and check-in (second change); layouts of cards, Settings, Stats and the activity page (third change).
