// Window-level pointer tracking shared by the step builder and the planner (design D10).
// Listens on window, not on the element, because the dragged element may be recreated meanwhile.
// Returns the cleanup; `end(true)` is a release, `end(false)` a cancel or Escape.
export function trackPointer(
	move: (e: PointerEvent) => void,
	end: (commit: boolean, e?: PointerEvent) => void
): () => void {
	const up = (e: PointerEvent) => end(true, e);
	const cancel = () => end(false);
	const esc = (e: KeyboardEvent) => {
		if (e.key !== 'Escape') return;
		e.preventDefault();
		e.stopPropagation();
		end(false);
	};
	addEventListener('pointermove', move);
	addEventListener('pointerup', up);
	addEventListener('pointercancel', cancel);
	addEventListener('keydown', esc, true);
	return () => {
		removeEventListener('pointermove', move);
		removeEventListener('pointerup', up);
		removeEventListener('pointercancel', cancel);
		removeEventListener('keydown', esc, true);
	};
}
