// One return to the window fires `visibilitychange`, `focus` or both (design D12).
const MERGE_MS = 50;

/** Calls `fn` once per return to the window; returns the unsubscribe function. */
export function onReturn(fn: () => void): () => void {
	let pending: ReturnType<typeof setTimeout> | undefined;
	const back = () => {
		if (document.visibilityState !== 'visible') return;
		clearTimeout(pending);
		pending = setTimeout(fn, MERGE_MS);
	};
	document.addEventListener('visibilitychange', back);
	window.addEventListener('focus', back);
	return () => {
		clearTimeout(pending);
		document.removeEventListener('visibilitychange', back);
		window.removeEventListener('focus', back);
	};
}
