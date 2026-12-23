# Proposal

## Why

Every screen renders its content with `{#if data}` once a request resolves, so cards, charts and lists pop in after a moment and push the layout around. The app should feel calm and predictable: while something loads, its place on screen should already show what is coming. This lands first so the new Stats and Health screens are built on it.

## What Changes

- A shared skeleton placeholder (a block in the surface tones with a light shimmer) and a shared loading pattern for every region that waits for data.
- Dashboard, Activities (first page and "load more"), activity detail (header and summary, charts, map, zones, laps), Planner (weeks) and Settings show skeletons in the shape and size of their content while loading.
- A placeholder gives way to the content in place, or to the error message when the load fails. No spinners anywhere; actions whose result has no predictable shape (Sync now, Push) keep their existing busy state on the button.
- Reduced motion turns the shimmer off.

## Capabilities

### New Capabilities

### Modified Capabilities
- `app-shell`: adds skeleton placeholders as a shared UI rule (shape, animation, reduced motion, error replacement) with one scenario per screen.

## Impact

- Frontend only: a new `lib/ui/Skeleton.svelte`, shimmer tokens in `tokens.css`, and loading branches in `routes/+page.svelte`, `routes/activities/+page.svelte`, `routes/activities/[id]/+page.svelte`, `routes/planner/+page.svelte`, `routes/settings/+page.svelte` and the cards they render.
- No API or data changes.
