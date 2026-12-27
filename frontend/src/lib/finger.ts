/**
 * A finger on `node` picks what is under it, and the pick stays after lifting until a press outside `root`.
 * With `touch-action: pan-y` (set by the caller) a vertical drag stays the page's: it cancels the pointer and drops the pick.
 * Touch pointers are captured implicitly, so the finger may leave the node (design D7).
 */
export function finger(
	node: HTMLElement,
	{
		pick,
		clear,
		root = node
	}: { pick: (e: PointerEvent) => void; clear: () => void; root?: HTMLElement }
) {
	let held = false;
	const drop = () => {
		if (held) clear();
		held = false;
	};
	const move = (e: PointerEvent) => {
		if (e.pointerType !== 'touch') return;
		held = true;
		pick(e);
	};
	const cancel = (e: PointerEvent) => e.pointerType === 'touch' && drop();
	const outside = (e: Event) => !root.contains(e.target as Node) && drop();
	node.addEventListener('pointerdown', move);
	node.addEventListener('pointermove', move);
	node.addEventListener('pointercancel', cancel);
	document.addEventListener('pointerdown', outside, true);
	return {
		destroy: () => {
			node.removeEventListener('pointerdown', move);
			node.removeEventListener('pointermove', move);
			node.removeEventListener('pointercancel', cancel);
			document.removeEventListener('pointerdown', outside, true);
		}
	};
}
