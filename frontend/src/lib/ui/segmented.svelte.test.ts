import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import Segmented from './Segmented.svelte';

afterEach(() => {
	document.body.innerHTML = '';
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

test('Segmented part width: hidden at mount, shown later, then other labels', () => {
	// spec: app-shell / Toggle fits its container / Step types on a phone
	let shown = false;
	let resized = () => {};
	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(cb: () => void) {
				resized = cb;
			}
			observe() {}
			disconnect() {}
		}
	);
	// a label is 10 px a character, nothing while the toggle is not laid out
	vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
		this: HTMLElement
	) {
		return shown ? this.textContent.trim().length * 10 : 0;
	});
	const of = (...l: string[]) => l.map((label, value) => ({ value, label }));
	const props = $state({ options: of('Rest', 'Cool down'), value: 0, label: 'T', disabled: true });
	const app = mount(Segmented, { target: document.body, props });
	flushSync();
	const width = () => document.querySelector<HTMLElement>('.track')!.style.getPropertyValue('--w');
	expect(width()).toBe('');
	shown = true;
	resized();
	expect(width()).toBe('91px'); // disabled toggles are sized too, with 1 px of slack
	props.options = of('Rest', 'Żółw'); // same count, shorter labels
	flushSync();
	expect(width()).toBe('41px');
	void unmount(app);
});
