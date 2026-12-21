import { afterEach, expect, test, vi } from 'vitest';
import { type Component, createRawSnippet, flushSync, mount, unmount } from 'svelte';
import Button from './Button.svelte';
import Segmented from './Segmented.svelte';
import Message from './Message.svelte';
import Icon from './Icon.svelte';
import Num from './Num.svelte';

let mounted: object[] = [];
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
});

const text = (t: string) => createRawSnippet(() => ({ render: () => `<span>${t}</span>` }));
const render = (c: unknown, props: Record<string, unknown>) => {
	mounted.push(mount(c as Component<Record<string, unknown>>, { target: document.body, props }));
	flushSync();
};

test.each(['primary', 'secondary', 'ghost', 'danger'] as const)('Button %s variant', (variant) => {
	// spec: app-shell / Shared buttons / Same look on every screen
	render(Button, { variant, children: text('Go'), title: 'tip' });
	const b = document.querySelector('button')!;
	expect(b.dataset.variant).toBe(variant);
	expect(b.type).toBe('button');
	expect(b.title).toBe('tip');
});

test('disabled Button ignores clicks', () => {
	// spec: app-shell / Shared buttons / Disabled button
	const onclick = vi.fn();
	render(Button, { disabled: true, onclick, children: text('Go') });
	const b = document.querySelector('button')!;
	b.click();
	expect(b.disabled).toBe(true);
	expect(onclick).not.toHaveBeenCalled();
});

const options = [
	{ value: '3m', label: '3m' },
	{ value: '1y', label: '1y' }
];
const pressed = () =>
	[...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-pressed'));

test('Segmented marks the selected option as pressed', () => {
	// spec: app-shell / Shared single-choice toggle / Pick a chart range
	render(Segmented, { options, value: '1y', label: 'Range' });
	expect(pressed()).toEqual(['false', 'true']);
	expect(document.querySelector('[role=group]')!.getAttribute('aria-label')).toBe('Range');
});

test('Segmented keeps the selection unless clearable', () => {
	// spec: app-shell / Shared single-choice toggle / Pick a chart range
	render(Segmented, { options, value: '1y', label: 'Range' });
	document.querySelectorAll('button')[1].click();
	flushSync();
	expect(pressed()).toEqual(['false', 'true']);
	document.querySelectorAll('button')[0].click();
	flushSync();
	expect(pressed()).toEqual(['true', 'false']);
});

test('clearable Segmented clears on the selected option', () => {
	// spec: app-shell / Shared single-choice toggle / Pick a chart range
	render(Segmented, { options, value: '1y', clearable: true, label: 'Range' });
	document.querySelectorAll('button')[1].click();
	flushSync();
	expect(pressed()).toEqual(['false', 'false']);
});

test('clearable Segmented hides the marker when cleared', () => {
	// spec: app-shell / Shared single-choice toggle / Cleared selection
	render(Segmented, { options, value: '1y', clearable: true, label: 'Range' });
	const thumb = document.querySelector('[data-testid=thumb]')!;
	expect(thumb.classList.contains('off')).toBe(false);
	document.querySelectorAll('button')[1].click();
	flushSync();
	expect(thumb.classList.contains('off')).toBe(true);
});

test('Segmented thumb is shown and direction follows the selection', () => {
	// spec: app-shell / Shared single-choice toggle / Marker slides
	render(Segmented, { options, value: '1y', label: 'Range' });
	const thumb = document.querySelector('[data-testid=thumb]')!;
	expect(thumb.classList.contains('off')).toBe(false);
	expect(thumb.classList.contains('fwd')).toBe(true);
	document.querySelectorAll('button')[0].click();
	flushSync();
	expect(thumb.classList.contains('back')).toBe(true);
	expect(thumb.classList.contains('off')).toBe(false);
});

test.each([
	['error', 'alert', 'Could not save'],
	['success', 'status', 'Saved'],
	['warning', 'status', 'Careful']
] as const)('Message %s', (kind, role, msg) => {
	// spec: app-shell / Status messages / Error message
	// spec: app-shell / Status messages / Success message
	render(Message, { kind, children: text(msg) });
	const el = document.querySelector(`[role=${role}]`)!;
	expect(el.classList.contains(kind)).toBe(true);
	expect(el.textContent).toBe(msg);
});

test.each(['dashboard', 'activities', 'planner', 'settings'] as const)('Icon %s', (name) => {
	// spec: app-shell / Top-level navigation / Destinations have icons and labels
	render(Icon, { name });
	expect(document.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
	expect(document.querySelector('svg')!.dataset.icon).toBe(name);
});

test('Num puts the number in .num and the unit outside', () => {
	// spec: app-shell / Typography / Numbers align in columns
	render(Num, { value: '42.18 km' });
	expect(document.querySelector('.num')!.textContent).toBe('42.18');
	expect(document.body.textContent).toBe('42.18\u00a0km');
});

test('Num puts every number in .num, units outside', () => {
	// spec: app-shell / Typography / Numbers align in columns
	render(Num, { value: '1 h 24 min' });
	expect([...document.querySelectorAll('.num')].map((n) => n.textContent)).toEqual(['1', '24']);
	expect(document.body.textContent).toBe('1\u00a0h\u00a024\u00a0min');
	document.body.innerHTML = '';
	render(Num, { value: '4:49 /km' });
	expect(document.querySelector('.num')!.textContent).toBe('4:49');
});

test.each([
	['-7', ['-7'], '-7'],
	['1:32:05', ['1:32:05'], '1:32:05'],
	['218 W', ['218'], '218 W'],
	['42.18 km', ['42.18'], '42.18 km']
])('Num %s', (value, nums, all) => {
	// spec: app-shell / Typography / Numbers align in columns
	render(Num, { value });
	expect([...document.querySelectorAll('.num')].map((n) => n.textContent)).toEqual(nums);
	expect(document.body.textContent).toBe(all);
});
