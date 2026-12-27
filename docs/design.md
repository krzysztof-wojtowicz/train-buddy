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
