type Box = { left: number; top: number; bottom: number };

// Desktop placement. 4 is the gap to the trigger, 8 the margin to the viewport (--space-2).
export function place(
	t: Box,
	size: { width: number; height: number },
	view: { left: number; width: number; height: number }
) {
	const below = view.height - t.bottom - 12;
	const over = t.top - 12;
	const above = below < size.height && over > below;
	return {
		above,
		left: Math.max(view.left + 8, Math.min(t.left, view.left + view.width - size.width - 8)),
		top: t.bottom + 4,
		bottom: view.height - t.top + 4,
		maxHeight: Math.max(above ? over : below, 96)
	};
}
