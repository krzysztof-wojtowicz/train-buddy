// the week's height transition (WeekHeader); happy-dom has no getAnimations
const sizing = () =>
	document
		.getAnimations?.()
		.some(
			(a) =>
				(a as CSSTransition).transitionProperty === 'grid-template-rows' &&
				a.playState !== 'finished'
		);

let cancel = () => {};

/**
 * Runs `change` (which switches the active week) while keeping `header` where it is on screen.
 * From 1100 px the sizes animate, so the correction runs every frame; below it they change at
 * once and a single correction before paint does it.
 */
export async function keepInPlace(header: Element, change: () => Promise<void>) {
	cancel(); // a quick second press replaces the running correction
	const top = header.getBoundingClientRect().top;
	await change();
	const fix = () => {
		if (!header.isConnected) return; // the page was left: its rect would read as 0
		const d = header.getBoundingClientRect().top - top;
		if (d) window.scrollBy(0, d);
	};
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (reduced || !matchMedia('(min-width: 1100px)').matches) fix();
	else {
		let stopped = false;
		const stop = () => (stopped = true);
		cancel = stop;
		addEventListener('wheel', stop, { once: true });
		addEventListener('touchmove', stop, { once: true });
		await new Promise<void>((done) => {
			const step = () => {
				if (stopped || !header.isConnected) return done();
				fix();
				// until the sizes stop, not for a fixed time: a slow first frame outlasts any clock
				if (sizing()) requestAnimationFrame(step);
				else done();
			};
			requestAnimationFrame(step);
		});
		removeEventListener('wheel', stop);
		removeEventListener('touchmove', stop);
		if (stopped || !header.isConnected) return;
	}
	// bring the expanded week into view; its scroll margins keep the header off the top edge
	const row = header.closest('[data-week]');
	if (!row) return;
	const s = getComputedStyle(row);
	const margins = (parseFloat(s.scrollMarginTop) || 0) + (parseFloat(s.scrollMarginBottom) || 0);
	// 'nearest' does nothing for a week that spans the whole screen, even with its header cut off
	const tall = row.getBoundingClientRect().height + margins > innerHeight;
	row.scrollIntoView({ block: tall ? 'start' : 'nearest', behavior: reduced ? 'auto' : 'smooth' });
}
