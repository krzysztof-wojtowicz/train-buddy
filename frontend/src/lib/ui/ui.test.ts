import { afterEach, expect, test, vi } from 'vitest';
import { type Component, createRawSnippet, flushSync, mount, unmount } from 'svelte';
import Button from './Button.svelte';
import Segmented from './Segmented.svelte';
import Message from './Message.svelte';
import Icon from './Icon.svelte';
import Num from './Num.svelte';
import SportIcon from './SportIcon.svelte';

let mounted: object[] = [];
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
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

// WeekPicker: current week is Monday 21 Dec 2026
import WeekPicker from './WeekPicker.svelte';
const CUR = '2026-12-21';
const picker = (value: string) => {
	const props = {
		current: CUR,
		get value() {
			return value;
		},
		set value(v: string) {
			value = v;
		}
	};
	render(WeekPicker, props);
	return props;
};
const btn = (label: string) =>
	document.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
const trigger = () => document.querySelector<HTMLButtonElement>('.trigger')!;
const opts = () => [...document.querySelectorAll<HTMLElement>('[role=option]')];
const press = (el: Element, key: string) => {
	el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
	flushSync();
};

test('Previous week by arrow', () => {
	// spec: dashboard / Week picker / Previous week by arrow
	const p = picker('2026-12-14');
	btn('Previous week').click();
	flushSync();
	expect(p.value).toBe('2026-12-07');
});

test('No week after the current one', () => {
	// spec: dashboard / Week picker / No week after the current one
	const p = picker(CUR);
	expect(btn('Next week').disabled).toBe(true);
	btn('Next week').click();
	expect(p.value).toBe(CUR);
});

test('spec: dashboard / Recent weeks only / Oldest week reached', () => {
	picker('2026-11-23');
	expect(btn('Previous week').disabled).toBe(true);
});

test('spec: dashboard / Recent weeks only / Week list length', () => {
	picker('2026-12-14');
	trigger().click();
	flushSync();
	expect(opts().map((o) => o.textContent?.trim())).toEqual([
		'This week',
		'Last week',
		'7–13 Dec',
		'30 Nov – 6 Dec',
		'23–29 Nov'
	]);
	expect(btn('Previous week').disabled).toBe(false);
});

test('Pick from the list', () => {
	// spec: dashboard / Week picker / Pick from the list
	const p = picker('2026-12-14');
	trigger().click();
	flushSync();
	expect(trigger().getAttribute('aria-expanded')).toBe('true');
	expect(opts()).toHaveLength(5);
	expect(
		opts()
			.map((o) => o.textContent?.trim())
			.slice(0, 3)
	).toEqual(['This week', 'Last week', '7–13 Dec']);
	expect(opts()[1].getAttribute('aria-selected')).toBe('true');
	opts()[3].click();
	flushSync();
	expect(p.value).toBe('2026-11-30');
	expect(document.querySelector('[role=listbox]')).toBeNull();
});

test('Close by keyboard', async () => {
	// spec: dashboard / Week picker / Close by keyboard
	const p = picker('2026-12-14');
	trigger().click();
	await vi.waitFor(() => expect(document.activeElement).toBe(opts()[1]));
	press(opts()[1], 'ArrowDown');
	expect(document.activeElement).toBe(opts()[2]);
	press(opts()[2], 'Escape');
	expect(document.querySelector('[role=listbox]')).toBeNull();
	expect(document.activeElement).toBe(trigger());
	expect(p.value).toBe('2026-12-14');
	trigger().click();
	await vi.waitFor(() => expect(opts()).toHaveLength(5));
	press(document.activeElement!, 'Enter');
	expect(p.value).toBe('2026-12-14');
});

test('Click outside closes the list', async () => {
	// spec: dashboard / Week picker (list closes on a click outside it)
	picker(CUR);
	trigger().click();
	await vi.waitFor(() => expect(opts()).toHaveLength(5));
	document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
	flushSync();
	expect(document.querySelector('[role=listbox]')).toBeNull();
});

test('List stays on screen', async () => {
	// spec: dashboard / Stable week picker / List stays on screen
	vi.stubGlobal('innerHeight', 700);
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		return (this.matches('ul') ? { height: 300 } : { bottom: 600 }) as unknown as DOMRect;
	});
	picker(CUR);
	trigger().click();
	await vi.waitFor(() => expect(document.querySelector('ul.above')).not.toBeNull());
});

test('List opens below when there is room', async () => {
	// spec: dashboard / Stable week picker / List stays on screen (edge: room below)
	vi.stubGlobal('innerHeight', 1000);
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		return (this.matches('ul') ? { height: 300 } : { bottom: 200 }) as unknown as DOMRect;
	});
	picker(CUR);
	trigger().click();
	await vi.waitFor(() => expect(opts()).toHaveLength(5));
	expect(document.querySelector('ul.above')).toBeNull();
});

test('spec: dashboard / Sport icons / Sport without icon', () => {
	render(SportIcon, { key: 'kitesurf' });
	expect(document.querySelector('svg')!.dataset.sportIcon).toBe('other');
	expect(document.querySelectorAll('svg circle, svg path').length).toBeGreaterThan(0);
});

test('spec: dashboard / Sport icons (every catalog sport has its own icon)', async () => {
	const { SPORT_ICONS } = await import('./sport-icons.js');
	const keys = [
		'run',
		'trail_run',
		'orienteering',
		'ride',
		'mtb_ride',
		'gravel_ride',
		'indoor_ride',
		'swim',
		'strength',
		'yoga',
		'mobility',
		'padel',
		'disc_golf',
		'other'
	];
	for (const k of keys) expect(SPORT_ICONS[k], k).toBeTruthy();
});

test('Segmented content snippet replaces the text, keeps the label and resets when clearable', () => {
	// spec: activity-feedback / Feedback form on the detail screen / Save on screen (feel slider)
	const opts = [1, 2, 3].map((v) => ({ value: v, label: `Feel ${v}` }));
	let value: number | null = 2;
	render(Segmented, {
		options: opts,
		label: 'Feel',
		clearable: true,
		content: createRawSnippet<[{ value: number }]>((o) => ({
			render: () => `<svg data-face="${o().value}"></svg>`
		})),
		get value() {
			return value;
		},
		set value(v: number | null) {
			value = v;
		}
	});
	const b = [...document.querySelectorAll('button')];
	expect(b.map((x) => x.getAttribute('aria-label'))).toEqual(['Feel 1', 'Feel 2', 'Feel 3']);
	expect(b.map((x) => x.textContent.trim())).toEqual(['', '', '']);
	expect(b[1].querySelector('[data-face="2"]')).not.toBeNull();
	b[2].click();
	flushSync();
	expect(value).toBe(3);
	b[2].click(); // keyboard Enter/Space on a button fires click
	flushSync();
	expect(value).toBeNull();
});
