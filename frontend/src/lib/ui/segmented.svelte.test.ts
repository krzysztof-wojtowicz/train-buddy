import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import Segmented from './Segmented.svelte';

let app: object;
afterEach(() => {
	void unmount(app);
	document.body.innerHTML = '';
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

/** A layout for `n` parts: `label` px of text and the padding of the current fit, in a `box` px track. */
function layout(n: number, label: number) {
	const env = { box: 1000, resized: () => {} };
	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(cb: () => void) {
				env.resized = cb;
			}
			observe() {}
			disconnect() {}
		}
	);
	const track = (e: HTMLElement) => e.closest<HTMLElement>('.track')!;
	const part = (e: HTMLElement) => label + (track(e).dataset.fit === 'row' ? 20 : 8);
	const get = (k: keyof HTMLElement, f: (e: HTMLElement) => number) =>
		vi.spyOn(HTMLElement.prototype, k as 'offsetLeft', 'get').mockImplementation(function (
			this: HTMLElement
		) {
			return f(this);
		});
	get('offsetWidth', part);
	get('offsetLeft', (e) => part(e) * [...track(e).querySelectorAll('button')].indexOf(e as never));
	get('scrollWidth', part);
	get('clientWidth', (e) =>
		e.classList.contains('track')
			? env.box
			: env.box / Number(track(e).style.getPropertyValue('--per-row') || n)
	);
	const options = Array.from({ length: n }, (_, value) => ({ value, label: `L${value}` }));
	app = mount(Segmented, { target: document.body, props: { options, value: 0, label: 'T' } });
	flushSync();
	const el = document.querySelector<HTMLElement>('.track')!;
	return (box: number) => {
		env.box = box;
		env.resized();
		return [el.dataset.fit, el.style.getPropertyValue('--per-row')];
	};
}

test('one row wherever the labels fit, with less padding before a second row', () => {
	// spec: app-shell / Toggle fits its container / One row
	const at = layout(3, 60);
	expect(at(241)).toEqual(['row', '']);
	expect(at(205)).toEqual(['tight', '']);
	expect(at(400)[0]).toBe('row'); // wider again
});

test.each([
	[10, '5'],
	[5, '3'],
	[4, '2']
])('%i parts that do not fit split into two equal rows', (n, perRow) => {
	// spec: app-shell / Toggle fits its container / Two equal rows
	expect(layout(n, 60)(68 * Number(perRow))).toEqual(['rows', perRow]);
});
