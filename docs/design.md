# Design rules

Read before any UI work. Tokens and shared controls: the Frontend section of [`engineering.md`](engineering.md).

1. One main figure per card, at least twice the size of its label. Labels are muted and in sentence case, never uppercase.
2. No bordered box inside a card. Separate rows with space or one hairline; a pressable row uses the `--surface-2` fill.
3. Color carries meaning (sport, zone, state, action). No colored text for decoration, no gradient on text, buttons or cards, no glow, no shadow.
4. Units are smaller and muted next to their number. Numbers use `Num`.
5. Density follows importance: the first card of a page is roomy, reference tables are tight. Do not give every card the same grid.
6. Copy is short and concrete. No sentence that explains what the user already sees.
7. Motion explains a change (drawing, sliding, crossfading) once, under 1.3 s, and never loops.
8. Icons only where they are faster to read than the word.
9. Design for two devices: a MacBook Pro 14" (1512x982 CSS px) and an iPhone 18 Pro (402x874 and 874x402, touch). "Phone" means `(max-width: 767px), (max-height: 480px)`; the navigation is a bottom bar below 768 px and a sidebar from there.
10. Hover only where it exists: every `:hover` rule sits in `@media (hover: hover)` (a test checks it), hover handlers use `pointerenter` and ignore touch. Pressed feedback uses `:active`.
11. Opening a dialog or list by pointer or touch focuses no field, button or option in it, so no keyboard pops up: the container takes focus. Tab and the arrow keys still reach everything.
12. Modal dialogs use `ui/Dialog`: fixed header and footer, only the body scrolls, the page behind is locked. On a phone it is a full-width sheet at the bottom. Content never changes its width or scrolls it sideways (grids are `minmax(0, 1fr)`).
13. Option lists, menus and calendars use `ui/Popover`: top layer, placed by the trigger on desktop, a bottom sheet with 44 px options on a phone. Escape closes the list before the dialog.
14. Gauges use `ui/Gauge`: a 240 degree arc with its text inside. It fills in one color for a score out of 100, or shows five rating bands (`--rating-1` to `--rating-5`) with a pointer. The level or rating is also written, so color is never alone. It moves in 300 ms, at once under reduced motion.
15. A chip (lap, plan step, threshold) is a tint of its step or zone color, `--radius-sm`, one line, the zone muted inside it, equal width within a table, no side bar.
16. An activity tile is one grid laid out by its own width: below 34rem icon, name, date and track on top, values under them, the profile full width; from 34rem values under the name, profile and track on the right. Values wrap as a row with gaps and no dividers. "RPE and feel not set" shows on Last activity only.
