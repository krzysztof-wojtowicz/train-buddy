const MS = 220; // a little over the 200 ms grid-rows transition

let cancel = () => {};

/** Runs `change` (which switches the active week) while keeping `header` where it is on screen. */
export async function keepInPlace(header: Element, change: () => Promise<void>) {
	cancel(); // a quick second press replaces the running correction
	const top = header.getBoundingClientRect().top;
	await change();
	const fix = () => {
		const d = header.getBoundingClientRect().top - top;
		if (d) window.scrollBy(0, d);
	};
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (reduced) fix();
	else {
		let stopped = false;
		const stop = () => (stopped = true);
		cancel = stop;
		addEventListener('wheel', stop, { once: true });
		addEventListener('touchmove', stop, { once: true });
		const t0 = performance.now();
		await new Promise<void>((done) => {
			const step = () => {
				if (stopped || performance.now() - t0 > MS) return done();
				fix();
				requestAnimationFrame(step);
			};
			requestAnimationFrame(step);
		});
		removeEventListener('wheel', stop);
		removeEventListener('touchmove', stop);
		if (stopped) return;
	}
	// bring the expanded week into view, but never push its header off the top
	const bottom = header.closest('[data-week]')?.getBoundingClientRect().bottom ?? 0;
	const room = header.getBoundingClientRect().top - 8;
	const want = Math.min(bottom - innerHeight + 16, room);
	if (want > 0) window.scrollBy({ top: want, behavior: reduced ? 'auto' : 'smooth' });
}
