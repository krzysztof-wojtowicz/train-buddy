import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { type Component, flushSync, mount, unmount } from 'svelte';
import ActivityTile from './ActivityTile.svelte';
import DateRangePicker from './DateRangePicker.svelte';
import MetricToggle from './MetricToggle.svelte';
import FeelFace from './FeelFace.svelte';
import Num from './Num.svelte';
import SportPicker from './SportPicker.svelte';
import type { ActivitySummary, Sport } from '../api';

// calendars open on the current month
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T12:00:00Z') }));
afterAll(() => void vi.useRealTimers());

let mounted: object[] = [];
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});
const render = (c: unknown, props: Record<string, unknown>) => {
	mounted.push(mount(c as Component<Record<string, unknown>>, { target: document.body, props }));
	flushSync();
};
const press = (el: Element, key: string) => {
	el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
	flushSync();
};
const click = (el: Element | null) => {
	(el as HTMLElement).click();
	flushSync();
};

const run: ActivitySummary = {
	id: 'a1',
	name: 'Morning Run',
	start_time: '2026-12-20T07:00:00Z',
	utc_offset_s: 3600,
	sport_key: 'run',
	distance_m: 10200,
	moving_time_s: 3120,
	elevation_gain_m: null,
	avg_hr: null,
	track: [
		[0, 32],
		[48, 10],
		[96, 32]
	],
	profile: [
		{ type: 'interval', duration_s: 1800, intensity: 0.8 },
		{ type: 'rest', duration_s: 300, intensity: null }
	],
	load: 64,
	rpe: null,
	feel: null,
	load_method: 'hr'
};

test('Tile of a run', () => {
	// spec: activity-log / Activity tiles / Tile of a run
	render(ActivityTile, { activity: run, family: 'run' });
	const a = document.querySelector('a')!;
	expect(a.getAttribute('href')).toBe('/activities/a1');
	expect(a.querySelector<HTMLElement>('i')!.style.background).toBe('var(--sport-run)');
	expect(a.querySelector('[data-sport-icon=run]')).not.toBeNull();
	const t = a.textContent.replaceAll(' ', ' ');
	expect(t).toMatch(/Morning Run.*20 Dec 2026.*52 min.*10\.2 km.*64 ?HR/);
	const line = a.querySelector('polyline')!;
	expect(line.getAttribute('points')).toBe('0,32 48,10 96,32');
	expect(line.getAttribute('stroke')).toBe('var(--sport-run)');
});

test('Tile shows no load when the method is none', () => {
	// spec: activity-log / Training load on the activity screens / No load shown
	render(ActivityTile, { activity: { ...run, load: 0, load_method: 'none' }, family: 'run' });
	expect(document.querySelector('a')!.textContent).not.toMatch(/HR|load|\b0\b/i);
});

test('Tile shows the profile left of the track', () => {
	// spec: activity-log / Activity tiles / Tile of a run
	render(ActivityTile, { activity: run, family: 'run' });
	const p = document.querySelector('svg[aria-label="Workout profile"]')!;
	expect(p.querySelectorAll('rect')).toHaveLength(2);
	expect(
		p.compareDocumentPosition(document.querySelector('svg[aria-label=Track]')!) &
			Node.DOCUMENT_POSITION_FOLLOWING
	).toBeTruthy();
});

test('Tile without track', () => {
	// spec: activity-log / Activity tiles / Tile without track
	render(ActivityTile, { activity: { ...run, track: null, sport_key: 'indoor' }, family: 'ride' });
	expect(document.querySelector('svg[aria-label=Track]')).toBeNull();
	expect(document.querySelector('svg[aria-label="Workout profile"]')).not.toBeNull();
});

test('Tile omits missing values and shows the label only when given', () => {
	// spec: activity-log / Activity tiles (missing values omitted)
	render(ActivityTile, {
		activity: { ...run, distance_m: null, moving_time_s: null },
		family: 'run',
		label: 'Last activity'
	});
	const t = document.querySelector('a')!.textContent.replaceAll(' ', ' ');
	expect(t).toContain('Last activity');
	expect(t).not.toMatch(/km|min/);
});

// SportPicker
const SPORTS: Sport[] = [
	{ key: 'run', name: 'Run', family: 'run', has_gps: true, indoor: false },
	{ key: 'ride', name: 'Ride', family: 'ride', has_gps: true, indoor: false },
	{ key: 'gravel_ride', name: 'Gravel ride', family: 'ride', has_gps: true, indoor: false }
];
type Choice = { kind: 'sport' | 'family'; key: string } | null;
const sportPicker = (value: Choice, extra: Record<string, unknown> = {}) => {
	const props = {
		sports: SPORTS,
		get value() {
			return value;
		},
		set value(v: Choice) {
			value = v;
		},
		...extra
	};
	render(SportPicker, props);
	return props;
};
const trigger = () => document.querySelector<HTMLButtonElement>('.trigger')!;
const opts = () => [...document.querySelectorAll<HTMLElement>('[role=option]')];
const names = () =>
	[...document.querySelectorAll('li')].map((l) => l.textContent.replaceAll(/\s+/g, ' ').trim());

test('SportPicker groups sports under family headers with icons', () => {
	// spec: activity-log / Sport filter picker (grouped by family, icon and color)
	sportPicker(null);
	click(trigger());
	expect(names()).toEqual(['Run', 'Run', 'Ride', 'Ride', 'Gravel ride']);
	const lis = [...document.querySelectorAll('li')];
	expect(lis[0].getAttribute('role')).toBe('presentation');
	expect(lis[1].querySelector('[data-sport-icon=run]')).not.toBeNull();
	expect(lis[4].querySelector<HTMLElement>('i')!.style.background).toBe('var(--sport-ride)');
	expect(opts()).toHaveLength(3);
});

test('SportPicker filters by the Winter family', () => {
	// spec: sport-catalog / Winter sports / Filter by family
	sportPicker(null, {
		sports: [
			{ key: 'ice_skating', name: 'Ice skating', family: 'winter', has_gps: true, indoor: false },
			{ key: 'nordic_ski', name: 'Nordic ski', family: 'winter', has_gps: true, indoor: false }
		]
	});
	click(trigger());
	expect(names()).toEqual(['Winter', 'Ice skating', 'Nordic ski']);
	// own icons, not the `other` fallback
	for (const k of ['ice_skating', 'nordic_ski'])
		expect(document.querySelector(`[data-sport-icon=${k}]`)).not.toBeNull();
});

test('a family header is selectable only with families', () => {
	// spec: activity-log / Sport filter picker / Pick a family
	const p = sportPicker(null, { families: true });
	click(trigger());
	expect(opts()).toHaveLength(5);
	click(opts()[2]); // Ride header
	expect(p.value).toEqual({ kind: 'family', key: 'ride' });
});

test('Pick a sport', () => {
	// spec: activity-log / Sport filter picker / Pick a sport
	const p = sportPicker(null);
	click(trigger());
	click(opts()[2]);
	expect(p.value).toEqual({ kind: 'sport', key: 'gravel_ride' });
});

test('the All sports row exists only with all, and clears the choice', () => {
	// spec: activity-log / Sport filter picker / Back to all
	const p = sportPicker({ kind: 'sport', key: 'run' }, { all: true });
	click(trigger());
	expect(opts()[0].textContent.trim()).toBe('All sports');
	click(opts()[0]);
	expect(p.value).toBeNull();
});

test('the trigger shows the chosen family, sport or All sports', () => {
	// spec: activity-log / Sport filter picker (the picker shows the choice)
	for (const [value, all, text] of [
		[{ kind: 'family', key: 'ride' }, false, 'Ride'],
		[{ kind: 'sport', key: 'gravel_ride' }, false, 'Gravel ride'],
		[null, true, 'All sports']
	] as const) {
		document.body.innerHTML = '';
		sportPicker(value, { families: true, all });
		expect(trigger().textContent.trim()).toBe(text);
	}
});

test('no All sports row without all', () => {
	// spec: activity-log / Sport filter picker (edit mode has no All row)
	sportPicker({ kind: 'sport', key: 'run' });
	click(trigger());
	expect(names()).not.toContain('All sports');
});

test('SportPicker keyboard: open, arrows, Enter, Escape', async () => {
	// spec: activity-log / Sport filter picker (keyboard)
	const p = sportPicker({ kind: 'sport', key: 'run' });
	press(trigger(), 'ArrowDown');
	await vi.waitFor(() => expect(document.activeElement).toBe(opts()[0]));
	press(opts()[0], 'ArrowDown');
	expect(document.activeElement).toBe(opts()[1]);
	press(opts()[1], 'Escape');
	expect(document.querySelector('[role=listbox]')).toBeNull();
	expect(document.activeElement).toBe(trigger());
	expect(p.value).toEqual({ kind: 'sport', key: 'run' });
	press(trigger(), 'ArrowDown');
	await vi.waitFor(() => expect(opts()).toHaveLength(3));
	press(opts()[0], 'ArrowDown');
	press(document.activeElement!, 'Enter');
	expect(p.value).toEqual({ kind: 'sport', key: 'ride' });
});

test('SportPicker closes when focus leaves the list', async () => {
	// spec: activity-log / Sport filter picker (keyboard)
	sportPicker(null);
	click(trigger());
	await vi.waitFor(() => expect(document.activeElement).toBe(opts()[0]));
	opts()[0].dispatchEvent(
		new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body })
	);
	flushSync();
	expect(document.querySelector('[role=listbox]')).toBeNull();
});

// DateRangePicker
const range = (from = '', to = '') => {
	const p = {
		get from() {
			return from;
		},
		set from(v: string) {
			from = v;
		},
		get to() {
			return to;
		},
		set to(v: string) {
			to = v;
		}
	};
	render(DateRangePicker, p);
	return p;
};
const day = (d: string) => document.querySelector(`[data-date="${d}"]`);

test('first click sets the start and the second the end', () => {
	// spec: activity-log / Date range and name filters on screen / Pick a date range
	const p = range('', '');
	click(trigger());
	click(day('2026-12-01'));
	expect(p.from).toBe('2026-12-01');
	click(day('2026-12-07'));
	expect([p.from, p.to]).toEqual(['2026-12-01', '2026-12-07']);
	expect(document.querySelector('[role=dialog]')).toBeNull();
});

test('a second click before the start swaps the days', () => {
	// spec: activity-log / Date range and name filters on screen / Pick a date range (swap)
	const p = range('2026-12-10', '2026-12-10');
	click(trigger());
	click(day('2026-12-15'));
	click(day('2026-12-02'));
	expect([p.from, p.to]).toEqual(['2026-12-02', '2026-12-15']);
});

test('DateRangePicker focuses the popup so Escape closes it', async () => {
	// spec: activity-log / Date range and name filters on screen (keyboard)
	range();
	click(document.querySelector('.trigger'));
	await vi.waitFor(() => expect(document.activeElement).toBe(document.querySelector('[popover]')));
	press(document.activeElement!, 'Escape');
	expect(document.querySelector('.pop')).toBeNull();
	click(document.querySelector('.trigger'));
	await vi.waitFor(() => expect(document.querySelector('.pop')).not.toBeNull());
	press(document.querySelector('.trigger')!, 'Escape');
	expect(document.querySelector('.pop')).toBeNull();
});

test('Clear empties the range', () => {
	// spec: activity-log / Date range and name filters on screen / Clear the range
	const p = range('2026-12-01', '2026-12-07');
	click(trigger());
	click([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Clear')!);
	expect([p.from, p.to]).toEqual(['', '']);
});

test('a week is picked with one click on any of its days', () => {
	// spec: planner / Week picker / A week years ago
	const p = { week: true, years: true, clearable: false, from: '2026-12-14', to: '2026-12-20' };
	render(DateRangePicker, p);
	const named = (t: string) =>
		[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t)!;
	click(trigger());
	expect(named('This week')).toBeUndefined();
	click(named('December 2026'));
	click(named('2022'));
	click(named('Mar'));
	day('2022-03-03')!.dispatchEvent(new Event('pointerenter'));
	flushSync();
	expect([...document.querySelectorAll('.hot')].map((d) => d.getAttribute('data-date'))).toEqual(
		[28, 1, 2, 3, 4, 5, 6].map((d) => `2022-0${d === 28 ? 2 : 3}-${String(d).padStart(2, '0')}`)
	);
	click(day('2022-03-03'));
	expect(trigger().textContent.trim()).toBe('28 Feb – 6 Mar 2022');
	click(trigger());
	click(named('This week'));
	expect(trigger().textContent.trim()).toBe('14 Dec – 20 Dec 2026');
});

test('month arrows move the calendar', () => {
	// spec: activity-log / Date range and name filters on screen (month navigation)
	range('2026-12-01', '2026-12-07');
	click(trigger());
	expect(document.querySelector('strong')!.textContent).toBe('December 2026');
	click(document.querySelector('[aria-label="Previous month"]'));
	expect(document.querySelector('strong')!.textContent).toBe('November 2026');
	click(document.querySelector('[aria-label="Next month"]'));
	click(document.querySelector('[aria-label="Next month"]'));
	expect(document.querySelector('strong')!.textContent).toBe('January 2027');
});

test('range label across years and for one day', () => {
	// spec: activity-log / Date range and name filters on screen (label)
	range();
	expect(trigger().textContent.trim()).toBe('Any date');
	document.body.innerHTML = '';
	range('2026-12-01', '2026-12-07');
	expect(trigger().textContent.trim()).toBe('1 Dec – 7 Dec 2026');
	document.body.innerHTML = '';
	range('2026-12-28', '2027-01-03');
	expect(trigger().textContent.trim()).toBe('28 Dec 2026 – 3 Jan 2027');
	document.body.innerHTML = '';
	range('2026-12-05', '2026-12-05');
	expect(trigger().textContent.trim()).toBe('5 Dec 2026');
});

// FeelFace
test('Feel face colors', () => {
	// spec: activity-feedback / Feedback form on the detail screen / Feel face colors
	render(FeelFace, { value: 1 });
	expect(document.querySelector<HTMLElement>('svg')!.style.color).toBe('var(--danger)');
	document.body.innerHTML = '';
	render(FeelFace, { value: 5 });
	expect(document.querySelector<HTMLElement>('svg')!.style.color).toBe('var(--success)');
});

test('each feel value has its own mouth', () => {
	// spec: activity-feedback / Feedback form on the detail screen / Feel face colors
	const mouths = [1, 2, 3, 4, 5].map((value) => {
		document.body.innerHTML = '';
		render(FeelFace, { value });
		return document.querySelector('.mouth')!.getAttribute('d');
	});
	expect(new Set(mouths).size).toBe(5);
});

test('DateRangePicker is placed from its trigger and follows a resize', async () => {
	// spec: app-shell / Date range picker within the viewport / Trigger at the right edge
	vi.stubGlobal('innerWidth', 1000);
	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
		this: HTMLElement
	) {
		return (this.hasAttribute('popover')
			? { height: 100, width: 272 }
			: { top: 100, bottom: 132, left: 800 }) as unknown as DOMRect;
	});
	const width = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1000);
	vi.stubGlobal('visualViewport', undefined);
	range();
	click(document.querySelector('.trigger'));
	const pop = () => document.querySelector<HTMLElement>('[popover]');
	await vi.waitFor(() => expect(pop()?.style.left).toBe('720px'));
	width.mockReturnValue(900);
	dispatchEvent(new Event('resize'));
	await vi.waitFor(() => expect(pop()?.style.left).toBe('620px'));
});

test('DateRangePicker popover is in the top layer, uncut by any container', async () => {
	// spec: app-shell / Date range picker within the viewport / Trigger at the right edge
	range();
	click(document.querySelector('.trigger'));
	await vi.waitFor(() => expect(document.querySelector('.pop')).not.toBeNull());
	expect(document.querySelector('[popover=auto] .pop')).not.toBeNull();
	click(document.querySelector('.pop .day'));
	expect(document.querySelector('.pop')).not.toBeNull(); // a click inside is not "away"
});

test('DateRangePicker trigger has a fixed width whatever the label', () => {
	// spec: app-shell / Fixed date range trigger width / Fixed trigger width
	range();
	const t = document.querySelector<HTMLElement>('.trigger')!;
	expect(t.classList.contains('fixed')).toBe(true);
});

test('DateRangePicker closes when something outside it scrolls', async () => {
	// spec: workout-editor / Workout dialog fields (the popup is fixed, so it must not drift)
	range();
	for (const fire of [() => document.body.dispatchEvent(new Event('scroll'))]) {
		click(document.querySelector('.trigger'));
		await vi.waitFor(() => expect(document.querySelector('.pop')).not.toBeNull());
		fire();
		await vi.waitFor(() => expect(document.querySelector('.pop')).toBeNull());
	}
	click(document.querySelector('.trigger'));
	await vi.waitFor(() => expect(document.querySelector('.pop')).not.toBeNull());
	document.querySelector('.pop')!.dispatchEvent(new Event('scroll'));
	expect(document.querySelector('.pop')).not.toBeNull();
});

test('the metric chip keeps a value slot while the cursor is away', () => {
	// spec: activity-analysis / Metric toggles / Chip width stays stable
	render(MetricToggle, { label: 'HR', color: 'red', on: true, value: '', ontoggle: () => {} });
	expect(document.querySelector('.val')).not.toBeNull();
});

test('the metric chip shows the value in the same slot when the cursor is on the chart', () => {
	// spec: activity-analysis / Metric toggles / Chip width stays stable
	render(MetricToggle, {
		label: 'HR',
		color: 'red',
		on: true,
		value: '142 bpm',
		ontoggle: () => {}
	});
	expect(document.querySelectorAll('.val')).toHaveLength(1);
	expect(document.querySelector('.val')!.textContent).toBe('142 bpm');
});

test('single mode picks one date with one click', () => {
	// spec: workout-editor / Workout dialog fields (single date picker)
	const p = { from: '', to: '' };
	render(DateRangePicker, {
		single: true,
		get from() {
			return p.from;
		},
		set from(v: string) {
			p.from = v;
		},
		get to() {
			return p.to;
		},
		set to(v: string) {
			p.to = v;
		}
	});
	click(trigger());
	click(day('2026-12-09'));
	expect([p.from, p.to]).toEqual(['2026-12-09', '2026-12-09']);
	expect(document.querySelector('.pop')).toBeNull();
});

test('days before min are disabled and cannot be picked', () => {
	// spec: workout-editor / Workout dialog fields / Past dates not selectable
	const p = { from: '2026-12-10', to: '2026-12-10' };
	render(DateRangePicker, { single: true, min: '2026-12-10', ...p });
	click(trigger());
	expect((day('2026-12-09') as HTMLButtonElement).disabled).toBe(true);
	expect((day('2026-12-10') as HTMLButtonElement).disabled).toBe(false);
	click(day('2026-12-09'));
	expect(document.querySelector('.pop')).not.toBeNull();
});

test('today and the chosen day are marked', () => {
	// spec: workout-editor / Compact date picker / Today and chosen day marked
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T12:00:00') });
	render(DateRangePicker, {
		single: true,
		min: '2026-12-23',
		from: '2026-12-25',
		to: '2026-12-25'
	});
	click(trigger());
	expect(day('2026-12-23')!.classList.contains('today')).toBe(true);
	expect(day('2026-12-25')!.classList.contains('edge')).toBe(true);
	expect(day('2026-12-24')!.classList.contains('today')).toBe(false);
	expect(document.querySelector('.pop small')!.textContent).toBe('Mo');
	vi.useRealTimers();
});

test('the years start with the one of the earliest day', () => {
	// spec: planner / Years of the week picker / Birth date known
	render(DateRangePicker, {
		week: true,
		years: true,
		clearable: false,
		min: '1999-03-11',
		max: '2028-12-31',
		from: '1999-03-15',
		to: '1999-03-21'
	});
	click(trigger());
	const named = (t: string) =>
		[...document.querySelectorAll<HTMLButtonElement>('button')].find(
			(b) => b.textContent.trim() === t
		)!;
	expect(document.querySelector<HTMLButtonElement>('[aria-label="Previous month"]')!.disabled).toBe(
		true
	);
	expect(day('1999-03-10')!.hasAttribute('disabled')).toBe(true);
	click(named('March 1999'));
	const years = [...document.querySelectorAll('[aria-label="Year"] button')];
	expect([years.length, years[0].textContent.trim(), years.at(-1)!.textContent.trim()]).toEqual([
		30,
		'1999',
		'2028'
	]);
	click(named('1999'));
	expect([named('Feb').disabled, named('Mar').disabled]).toEqual([true, false]);
});

test('Skeleton is a hidden block with the shared shimmer class', async () => {
	// spec: app-shell / Placeholder animation / Shimmer
	const Skeleton = (await import('./Skeleton.svelte')).default;
	render(Skeleton, { w: '4rem', h: '2rem' });
	const el = document.querySelector('.skeleton') as HTMLElement;
	expect(el.getAttribute('aria-hidden')).toBe('true');
	expect(el.style.width).toBe('4rem');
});

test('DateRangePicker closes when focus leaves the popover', async () => {
	// spec: app-shell / Date range picker within the viewport / Trigger at the right edge
	range();
	const t = document.querySelector<HTMLElement>('.trigger')!;
	click(t);
	await vi.waitFor(() => expect(document.querySelector('.pop')).not.toBeNull());
	const outside = document.createElement('button');
	document.body.appendChild(outside);
	document
		.querySelector('.pop')!
		.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: outside }));
	await vi.waitFor(() => expect(document.querySelector('.pop')).toBeNull());
	expect(document.activeElement).not.toBe(t); // focus goes where the user put it
	outside.remove();
});

test('Escape in the popover does not bubble to a parent dialog', async () => {
	// spec: app-shell / Date range picker within the viewport / Trigger at the right edge
	range();
	click(document.querySelector('.trigger'));
	await vi.waitFor(() => expect(document.querySelector('.pop')).not.toBeNull());
	const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
	document.querySelector('.pop')!.dispatchEvent(e);
	expect(e.defaultPrevented).toBe(true);
	await vi.waitFor(() => expect(document.querySelector('.pop')).toBeNull());
});

test.each(['5x', '1 h 5 min', '-3.5 km', 'Zm\u0119czenie 12:30', '-', ''])(
	'a number and its unit are one box: %j',
	(value) => {
		// spec: workout-editor / Preview of a past workout / Skipped intervals (the sign by the number)
		render(Num, { value });
		expect(document.body.children).toHaveLength(1);
		expect(document.body.firstElementChild!.textContent).toBe(value.replaceAll(' ', '\u00a0'));
	}
);

test('Tile with feedback', () => {
	// spec: activity-log / Activity tiles / Tile with feedback
	render(ActivityTile, { activity: { ...run, rpe: 7, feel: 4 }, family: 'run' });
	const a = document.querySelector('a')!;
	expect(a.textContent).toContain('7/10');
	expect(a.querySelector('[data-feel="4"]')).not.toBeNull();
});

test('a list tile without feedback says nothing about it', () => {
	// spec: activity-log / Activity tiles (RPE and feel when set)
	render(ActivityTile, { activity: { ...run, rpe: null, feel: null }, family: 'run' });
	expect(document.querySelector('a')!.textContent).not.toMatch(/not set|\/10/);
});

// manual: activity-log / Activity values stay whole / Long name on a phone (measured in a browser, group 7)
// manual: activity-log / Activity values stay whole / Desktop tile (measured in a browser, group 7)
