import { afterEach, expect, test, vi } from 'vitest';
import { keepInPlace } from '#lib/anchor.js';

afterEach(() => {
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	Reflect.deleteProperty(document, 'getAnimations');
});

// happy-dom animates nothing: `on` says whether the week's height is still in transition
function animating() {
	const state = { on: true };
	document.getAnimations = () =>
		state.on
			? [{ transitionProperty: 'grid-template-rows', playState: 'running' } as CSSTransition]
			: [];
	return state;
}

function setup(reduced: boolean, wide = true) {
	vi.stubGlobal('matchMedia', (q: string) => ({
		matches: q.includes('reduced-motion') ? reduced : wide
	}));
	const scrollBy = vi.fn();
	vi.stubGlobal('scrollBy', scrollBy);
	window.scrollBy = scrollBy;
	let top = 100;
	const row = document.createElement('section');
	row.dataset.week = '2026-12-28';
	const header = row.appendChild(document.createElement('div'));
	document.body.append(row);
	const into = vi.fn();
	row.scrollIntoView = into;
	header.getBoundingClientRect = () => ({ top, bottom: top + 10 }) as DOMRect;
	return { row, header, scrollBy, into, move: (t: number) => (top = t) };
}

test('Reduced motion: the correction runs once', async () => {
	/** spec: planner / Switching animation / Reduced motion */
	const { header, scrollBy, into, move } = setup(true);
	await keepInPlace(header, () => {
		move(140);
		return Promise.resolve();
	});
	expect(scrollBy).toHaveBeenCalledTimes(1);
	expect(scrollBy).toHaveBeenCalledWith(0, 40);
	expect(into).toHaveBeenCalledWith({ block: 'nearest', behavior: 'auto' });
});

test('One movement on a phone: one correction before paint, then one smooth scroll', async () => {
	/** spec: planner / Switching animation / One movement on a phone */
	const { header, scrollBy, into, move } = setup(false, false);
	const frame = vi.fn();
	vi.stubGlobal('requestAnimationFrame', frame);
	await keepInPlace(header, () => {
		move(140);
		return Promise.resolve();
	});
	expect(frame).not.toHaveBeenCalled();
	expect(scrollBy).toHaveBeenCalledTimes(1);
	expect(scrollBy).toHaveBeenCalledWith(0, 40);
	expect(into).toHaveBeenCalledTimes(1);
	expect(into).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' });
});

test.each([
	['taller than the screen is scrolled to its header', 900, 'start'],
	['that only fits without its margins counts as tall', innerHeight - 20, 'start'],
	['that fits is scrolled no further than needed', 300, 'nearest']
])('Header fully visible: a week %s', async (_, height, block) => {
	/** spec: planner / Switching animation / Header fully visible */
	const { row, header, into } = setup(false, false);
	row.style.scrollMarginTop = '16px';
	row.style.scrollMarginBottom = '16px';
	row.getBoundingClientRect = () => ({ height }) as DOMRect;
	await keepInPlace(header, () => Promise.resolve());
	expect(into).toHaveBeenCalledWith({ block, behavior: 'smooth' });
});

test('Header stays in place: a first frame slower than the animation still corrects', async () => {
	/** spec: planner / Switching animation / Header stays in place */
	const { header, scrollBy, move } = setup(false);
	const size = animating();
	const queue: (() => void)[] = [];
	vi.stubGlobal('requestAnimationFrame', (f: () => void) => queue.push(f));
	let now = 0;
	vi.spyOn(performance, 'now').mockImplementation(() => now);
	const p = keepInPlace(header, () => Promise.resolve());
	await Promise.resolve();
	await Promise.resolve();
	now = 1000; // the first frame comes late, the transition has hardly started
	queue.shift()!();
	move(140);
	size.on = false;
	queue.shift()?.();
	await p;
	expect(scrollBy).toHaveBeenCalledWith(0, 40);
});

test('Header stays in place: a wheel event stops the correction', async () => {
	/** spec: planner / Switching animation / Header stays in place */
	const { header, scrollBy, move } = setup(false);
	animating();
	const queue: (() => void)[] = [];
	vi.stubGlobal('requestAnimationFrame', (f: () => void) => queue.push(f));
	const off = vi.spyOn(window, 'removeEventListener');
	const p = keepInPlace(header, () => {
		move(140);
		return Promise.resolve();
	});
	await Promise.resolve();
	await Promise.resolve();
	queue.shift()!();
	expect(scrollBy).toHaveBeenCalledTimes(1);
	window.dispatchEvent(new Event('wheel'));
	queue.shift()!();
	await p;
	expect(scrollBy).toHaveBeenCalledTimes(1);
	expect(off).toHaveBeenCalledWith('wheel', expect.any(Function));
	expect(off).toHaveBeenCalledWith('touchmove', expect.any(Function));
});

test('Header stays in place: leaving the page during the animation stops the correction', async () => {
	/** spec: planner / Switching animation / Header stays in place */
	const { row, header, scrollBy, into, move } = setup(false);
	animating();
	const queue: (() => void)[] = [];
	vi.stubGlobal('requestAnimationFrame', (f: () => void) => queue.push(f));
	const p = keepInPlace(header, () => Promise.resolve());
	await Promise.resolve();
	await Promise.resolve();
	row.remove(); // the Planner is gone, a detached header reads as top 0
	move(0);
	queue.shift()!();
	await p;
	expect(queue).toHaveLength(0);
	expect(scrollBy).not.toHaveBeenCalled();
	expect(into).not.toHaveBeenCalled();
});
