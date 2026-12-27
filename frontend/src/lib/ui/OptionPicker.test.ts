import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import OptionPicker from './OptionPicker.svelte';

const OPTS = [
	{ value: '', label: 'None' },
	{ value: 'a', label: 'Alpha' },
	{ value: 'b', label: 'Beta' }
];
const onpick = vi.fn();
let m: object | undefined;

const show = (value = 'a') => {
	m = mount(OptionPicker as never, {
		target: document.body,
		props: { label: 'Pick', options: OPTS, value, onpick }
	});
	flushSync();
};
const trigger = () => document.querySelector<HTMLButtonElement>('button.trigger')!;
const opts = () => [...document.querySelectorAll<HTMLElement>('[role=option]')];
const open = async () => {
	trigger().click();
	await Promise.resolve();
	await Promise.resolve();
	flushSync();
};
const key = (k: string) =>
	(document.activeElement as HTMLElement).dispatchEvent(
		new KeyboardEvent('keydown', { key: k, bubbles: true })
	);

afterEach(() => {
	if (m) void unmount(m);
	m = undefined;
	document.body.innerHTML = '';
	vi.clearAllMocks();
});

test('spec: planner / Week plan in the week header (picker trigger shows the label of the value, first option when unknown)', () => {
	show('b');
	expect(trigger().textContent.trim()).toBe('Beta');
	void unmount(m!);
	document.body.innerHTML = '';
	show('zzz');
	expect(trigger().textContent.trim()).toBe('None');
});

test('opening focuses the selected option and sets aria-expanded', async () => {
	show('b');
	await open();
	expect(trigger().getAttribute('aria-expanded')).toBe('true');
	expect(document.activeElement).toBe(opts()[2]);
});

test('arrow keys move within bounds; Enter picks', async () => {
	show('a');
	await open();
	key('ArrowUp');
	key('ArrowUp');
	expect(document.activeElement).toBe(opts()[0]);
	key('ArrowDown');
	key('ArrowDown');
	key('ArrowDown');
	expect(document.activeElement).toBe(opts()[2]);
	key('Enter');
	flushSync();
	expect(onpick).toHaveBeenCalledExactlyOnceWith('b');
	expect(opts()).toHaveLength(0);
	expect(document.activeElement).toBe(trigger());
});

test('Escape closes without picking and returns focus to the trigger', async () => {
	show('a');
	await open();
	key('ArrowDown');
	key('Escape');
	flushSync();
	expect(onpick).not.toHaveBeenCalled();
	expect(opts()).toHaveLength(0);
	expect(document.activeElement).toBe(trigger());
});

test('picking the current value does not call onpick; ArrowDown on the trigger opens', async () => {
	show('a');
	trigger().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
	await Promise.resolve();
	await Promise.resolve();
	flushSync();
	expect(opts()).toHaveLength(3);
	opts()[1].click();
	flushSync();
	expect(onpick).not.toHaveBeenCalled();
});

test('a click outside closes the list', async () => {
	show('a');
	await open();
	document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
	flushSync();
	expect(opts()).toHaveLength(0);
});

test.each([
	['fits, so it stays under the trigger', 100, 100],
	['would pass the right edge, so it shifts left', 900, 1000 - 200 - 8],
	['is at the left edge, so it keeps a margin', 0, 8]
])('the list %s', async (_, left, expected) => {
	// spec: goals / Goal dialog (design D10: pickers not clipped)
	vi.stubGlobal('innerWidth', 1000); // happy-dom has no layout
	vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
		new DOMRect(left, 0, 80, 28)
	);
	show();
	await open();
	const list = document.querySelector<HTMLElement>('[role=listbox]')!;
	await vi.waitFor(() => expect(list.style.left).toBe(`${expected}px`));
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});
