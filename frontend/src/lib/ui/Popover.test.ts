import { readFileSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import Dialog from './Dialog.svelte';
import { place } from './popover.js';
import SportPicker from './SportPicker.svelte';
import source from './Popover.svelte?raw';

const view = { left: 0, width: 1512, height: 982 };
const size = { width: 224, height: 300 };

test('place: below when the list fits there', () => {
	// spec: app-shell / Option lists in one layer / Near the bottom on a desktop (room below)
	expect(place({ left: 40, top: 100, bottom: 132 }, size, view)).toMatchObject({
		above: false,
		left: 40,
		top: 136,
		maxHeight: 982 - 132 - 4 - 8
	});
});

test('place: above when there is more room there', () => {
	// spec: app-shell / Option lists in one layer / Near the bottom on a desktop
	// spec: activity-log / Sport filter picker / Popup stays in the viewport
	const p = place({ left: 40, top: 900, bottom: 932 }, size, view);
	expect(p).toMatchObject({ above: true, bottom: 982 - 900 + 4, maxHeight: 900 - 4 - 8 });
});

test.each([
	['the right edge', 1500, 1512 - 224 - 8],
	['the left edge', 0, 8]
])('place: clamped 8 px inside %s', (_, left, expected) => {
	// spec: app-shell / Date range picker within the viewport / Trigger at the right edge
	// spec: app-shell / Date range picker within the viewport / Phone viewport
	expect(place({ left, top: 100, bottom: 132 }, size, view).left).toBe(expected);
});

test('place: stays inside the visible window (scrollbar, pinch zoom)', () => {
	// spec: app-shell / Date range picker within the viewport / Scrollbar shown
	const at = (left: number, v: Partial<typeof view>) =>
		place({ left, top: 100, bottom: 132 }, size, { ...view, ...v }).left;
	expect(at(1500, { width: 1497 })).toBe(1497 - 224 - 8);
	expect(at(1700, { left: 1400, width: 400 })).toBe(1800 - 8 - 224);
});

test.each([
	[
		'neither side fits, so the larger one (below)',
		{ top: 300, bottom: 332 },
		false,
		700 - 332 - 12
	],
	['hardly any room keeps a usable height', { top: 4, bottom: 690 }, false, 96]
])('place: %s', (_, t, above, maxHeight) => {
	// spec: activity-log / Sport filter picker / Popup stays in the viewport
	const p = place({ left: 10, ...t }, { width: 224, height: 900 }, { ...view, height: 700 });
	expect(p).toMatchObject({ above, maxHeight });
});

let mounted: object[] = [];
afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
});

const SPORTS = [
	{ key: 'run', name: 'Run', family: 'run', has_gps: true, indoor: false },
	{ key: 'ride', name: 'Ride', family: 'ride', has_gps: true, indoor: false }
];
const picker = (target: Element = document.body) => {
	mounted.push(
		mount(SportPicker, { target, props: { sports: SPORTS, value: { kind: 'sport', key: 'ride' } } })
	);
	flushSync();
	return target.querySelector<HTMLButtonElement>('.trigger')!;
};
const list = () => document.querySelector<HTMLElement>('[popover]');
const opts = () => [...document.querySelectorAll<HTMLElement>('[role=option]')];
const press = (key: string, el: Element = document.activeElement!) => {
	el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
	flushSync();
};
const tap = (el: HTMLElement) => {
	el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
	flushSync();
};

test('a list opened by pointer focuses the container, not an option', () => {
	// spec: app-shell / No field is focused on opening / Arrow key in a list
	const t = picker();
	tap(t);
	expect(document.activeElement).toBe(list());
	press('ArrowDown');
	expect(document.activeElement).toBe(opts()[1]); // the selected one
});

test('a list opened by keyboard focuses the selected option', () => {
	// spec: app-shell / No field is focused on opening / List opened by keyboard
	press('ArrowDown', picker());
	expect(document.activeElement).toBe(opts()[1]);
});

test('the list is in the top layer, inside the dialog, with a title for the sheet', () => {
	// spec: app-shell / Option lists in one layer / List inside a dialog
	// spec: app-shell / Option lists in one layer / Sport filter on a phone (structure; manual)
	// spec: activity-log / Sport filter picker / Last sport on a phone (structure; manual)
	const children = createRawSnippet(() => ({ render: () => '<div id="slot"></div>' }));
	mounted.push(mount(Dialog, { target: document.body, props: { title: 'T', children } }));
	flushSync();
	tap(picker(document.querySelector('#slot')!));
	expect(list()!.getAttribute('popover')).toBe('auto');
	expect(list()!.closest('dialog')).not.toBeNull();
	expect(list()!.querySelector('.title')!.textContent).toBe('Sport');
	expect(source).toMatch(/max-height: 70dvh/);
	expect(source).toMatch(/min-height: 44px/);
});

test('Escape closes the list alone and focuses its trigger', () => {
	// spec: app-shell / Option lists in one layer / Escape closes the list first
	const children = createRawSnippet(() => ({ render: () => '<div id="slot"></div>' }));
	mounted.push(mount(Dialog, { target: document.body, props: { title: 'T', children } }));
	flushSync();
	const t = picker(document.querySelector('#slot')!);
	tap(t);
	press('Escape');
	expect(list()).toBeNull();
	expect(document.querySelector('dialog[open]')).not.toBeNull();
	expect(document.activeElement).toBe(t);
});

test('a press outside (light dismiss) or on the trigger closes the list', () => {
	// spec: app-shell / Option lists in one layer / Escape closes the list first (press outside)
	const t = picker();
	tap(t);
	expect((t as HTMLButtonElement & { popoverTargetElement: Element }).popoverTargetElement).toBe(
		list()
	); // the trigger is the invoker, so pressing it is not light dismiss
	list()!.hidePopover();
	flushSync();
	expect(list()).toBeNull();
	tap(t);
	tap(t);
	expect(list()).toBeNull();
});

const stubTrigger = () => {
	vi.stubGlobal('innerHeight', 700); // happy-dom has no layout
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		return (this.hasAttribute('popover')
			? { width: 224, height: 300 }
			: { top: 568, bottom: 600, left: 40, width: 260 }) as unknown as DOMRect;
	});
};

test('on a desktop the list takes its place from the trigger', () => {
	// spec: activity-log / Sport filter picker / Popup stays in the viewport
	// spec: app-shell / Option lists in one layer / Near the bottom on a desktop
	stubTrigger();
	tap(picker());
	expect(list()!.style).toMatchObject({
		left: '40px',
		top: '',
		bottom: `${700 - 568 + 4}px`,
		maxHeight: `${568 - 12}px`,
		minWidth: '260px'
	});
});

test('on a phone the sheet is left to CSS and a page scroll does not close it', () => {
	// spec: activity-log / Sport filter picker / Popup stays in the viewport (bottom sheet)
	// spec: app-shell / Date range picker within the viewport / Phone viewport
	stubTrigger();
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	tap(picker());
	expect(list()!.getAttribute('style')).toBeNull();
	document.body.dispatchEvent(new Event('scroll'));
	flushSync();
	expect(list()).not.toBeNull();
});

test('pressing the trigger of an open list in a dialog closes it where buttons take no focus', () => {
	// spec: app-shell / Option lists in one layer / Escape closes the list first (press outside)
	const children = createRawSnippet(() => ({ render: () => '<div id="slot"></div>' }));
	mounted.push(mount(Dialog, { target: document.body, props: { title: 'T', children } }));
	flushSync();
	const t = picker(document.querySelector('#slot')!);
	tap(t);
	// Safari: the press moves focus to the nearest focusable ancestor, the dialog, before the click
	const to = document.querySelector('dialog');
	list()!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: to }));
	flushSync();
	tap(t);
	expect(list()).toBeNull();
});

test('a sheet locks the page behind it on a phone', () => {
	// spec: app-shell / Page behind a window is locked / Scroll over the page
	const css = readFileSync('src/lib/tokens.css', 'utf8');
	expect(css).toMatch(
		/@media \(max-width: 767px\), \(max-height: 480px\) {\s*html:has\(\.sheet:popover-open\) {\s*overflow: hidden;/
	);
	expect(css).toMatch(/html:has\(\.sheet:popover-open\) body {\s*pointer-events: none;/);
	expect(css).toMatch(/\.sheet {\s*pointer-events: auto;/);
});
