import { afterEach, expect, test, vi } from 'vitest';
import { keepInPlace } from '#lib/anchor.js';

afterEach(() => vi.unstubAllGlobals());

function setup(reduced: boolean) {
	vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
	const scrollBy = vi.fn();
	vi.stubGlobal('scrollBy', scrollBy);
	window.scrollBy = scrollBy;
	let top = 100;
	const header = document.createElement('div');
	header.getBoundingClientRect = () => ({ top, bottom: top + 10 }) as DOMRect;
	return { header, scrollBy, move: (t: number) => (top = t) };
}

test('Reduced motion: the correction runs once', async () => {
	/** spec: planner / Switching animation / Reduced motion */
	const { header, scrollBy, move } = setup(true);
	await keepInPlace(header, () => {
		move(140);
		return Promise.resolve();
	});
	expect(scrollBy).toHaveBeenCalledTimes(1);
	expect(scrollBy).toHaveBeenCalledWith(0, 40);
});

test('Header stays in place: a wheel event stops the correction', async () => {
	/** spec: planner / Switching animation / Header stays in place */
	const { header, scrollBy, move } = setup(false);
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
