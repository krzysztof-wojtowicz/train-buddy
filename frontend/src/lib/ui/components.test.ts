import { afterEach, expect, test, vi } from 'vitest';
import { type Component, flushSync, mount, unmount } from 'svelte';
import ActivityTile from './ActivityTile.svelte';
import DateRangePicker from './DateRangePicker.svelte';
import MetricToggle from './MetricToggle.svelte';
import FeelFace from './FeelFace.svelte';
import Num from './Num.svelte';
import SportPicker from './SportPicker.svelte';
import type { ActivitySummary, Sport } from '../api';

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
		{ type: 'steady', duration_s: 1800, intensity: 0.8 },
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

test('SportPicker opens above near the bottom edge', async () => {
	// spec: activity-log / Sport filter picker (list stays on screen)
	vi.stubGlobal('innerHeight', 700);
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		return (this.matches('ul') ? { height: 300 } : { top: 568, bottom: 600 }) as unknown as DOMRect;
	});
	sportPicker(null);
	click(trigger());
	await vi.waitFor(() => expect(document.querySelector('ul.above')).not.toBeNull());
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
	await vi.waitFor(() => expect(document.activeElement).toBe(document.querySelector('.pop')));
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

test('the sport list stays inside the viewport', async () => {
	// spec: activity-log / Sport filter picker / Popup stays in the viewport
	const rect = (o: Partial<DOMRect>) => () =>
		({ top: 0, bottom: 0, left: 0, width: 0, height: 0, ...o }) as DOMRect;
	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
		this: HTMLElement
	) {
		return this.tagName === 'UL'
			? rect({ height: 900, width: 224 })()
			: rect({ top: 500, bottom: 532, left: 40 })();
	});
	sportPicker(null);
	click(trigger());
	await vi.waitFor(() => expect(document.querySelector('ul.above')).not.toBeNull());
	expect(document.querySelector<HTMLElement>('ul')!.style.maxHeight).toBe(`${500 - 8}px`);
	vi.restoreAllMocks();
});

const stubRects = (ul: Partial<DOMRect>, trig: Partial<DOMRect>, h = 700, w = 1000) => {
	vi.stubGlobal('innerHeight', h);
	vi.stubGlobal('innerWidth', w);
	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
		this: HTMLElement
	) {
		return (this.tagName === 'UL' || this.classList.contains('pop') ? ul : trig) as DOMRect;
	});
};

test.each([
	['room below', { top: 100, bottom: 132 }, false, 700 - 132 - 8],
	['no room either side picks the larger one', { top: 300, bottom: 332 }, false, 700 - 332 - 8],
	['tiny space has a floor', { top: 4, bottom: 690 }, true, 96]
])('SportPicker placement: %s', async (_n, t, above, max) => {
	// spec: activity-log / Sport filter picker / Popup stays in the viewport
	stubRects({ height: 900, width: 224 }, { ...t, left: 10 });
	sportPicker(null);
	click(trigger());
	await vi.waitFor(() => expect(document.querySelector('ul')!.style.maxHeight).toBe(`${max}px`));
	expect(document.querySelector('ul')!.classList.contains('above')).toBe(above);
});

test.each([['SportPicker', 'ul.end', sportPicker]])(
	'%s right-aligns when it would leave the viewport sideways',
	async (_n, sel, mountIt) => {
		// spec: activity-log / Sport filter picker / Popup stays in the viewport
		stubRects({ height: 100, width: 300 }, { top: 100, bottom: 132, left: 800 });
		mountIt(null);
		click(document.querySelector('.trigger'));
		await vi.waitFor(() => expect(document.querySelector(sel)).not.toBeNull());
	}
);

test('DateRangePicker shifts left only as far as needed at the right edge', async () => {
	// spec: app-shell / Date range picker within the viewport / Trigger at the right edge
	stubRects(
		{ height: 100, width: 272 },
		{ top: 100, bottom: 132, left: 800, right: 984 },
		700,
		1000
	);
	range();
	click(document.querySelector('.trigger'));
	await vi.waitFor(() =>
		expect(document.querySelector<HTMLElement>('.pop')?.style.left).toBe('720px')
	);
	const left = parseFloat(document.querySelector<HTMLElement>('.pop')!.style.left);
	expect(left + 272).toBeLessThanOrEqual(1000 - 8);
});

test('DateRangePicker aligns with the left edge of its trigger by default', async () => {
	// spec: app-shell / Date range picker within the viewport / Trigger at the right edge
	stubRects(
		{ height: 100, width: 272 },
		{ top: 100, bottom: 132, left: 40, right: 232 },
		700,
		1000
	);
	range();
	click(document.querySelector('.trigger'));
	await vi.waitFor(() =>
		expect(document.querySelector<HTMLElement>('.pop')?.style.left).toBe('40px')
	);
});

test('DateRangePicker fits a phone viewport', async () => {
	// spec: app-shell / Date range picker within the viewport / Phone viewport
	stubRects(
		{ height: 100, width: 344 },
		{ top: 100, bottom: 132, left: 100, right: 340 },
		700,
		360
	);
	range();
	click(document.querySelector('.trigger'));
	await vi.waitFor(() =>
		expect(document.querySelector<HTMLElement>('.pop')?.style.left).toBe('8px')
	);
});

test('DateRangePicker stays open and re-places itself on resize', async () => {
	// spec: app-shell / Date range picker within the viewport / Phone viewport
	stubRects(
		{ height: 100, width: 272 },
		{ top: 100, bottom: 132, left: 800, right: 984 },
		700,
		1000
	);
	range();
	click(document.querySelector('.trigger'));
	await vi.waitFor(() =>
		expect(document.querySelector<HTMLElement>('.pop')?.style.left).toBe('720px')
	);
	vi.stubGlobal('innerWidth', 900);
	dispatchEvent(new Event('resize'));
	await vi.waitFor(() =>
		expect(document.querySelector<HTMLElement>('.pop')?.style.left).toBe('620px')
	);
});

test('DateRangePicker stays left of a vertical scrollbar', async () => {
	// spec: app-shell / Date range picker within the viewport / Scrollbar shown
	stubRects(
		{ height: 100, width: 272 },
		{ top: 100, bottom: 132, left: 800, right: 984 },
		700,
		1000
	);
	vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(985);
	range();
	click(document.querySelector('.trigger'));
	await vi.waitFor(() =>
		expect(document.querySelector<HTMLElement>('.pop')?.style.left).toBe('705px')
	);
	vi.restoreAllMocks();
});

test('DateRangePicker follows the visual viewport offset when pinch-zoomed', async () => {
	// spec: app-shell / Date range picker within the viewport / Trigger at the right edge
	stubRects(
		{ height: 100, width: 272 },
		{ top: 100, bottom: 132, left: 1600, right: 1784 },
		700,
		1000
	);
	vi.stubGlobal('visualViewport', { width: 400, offsetLeft: 1400 });
	range();
	click(document.querySelector('.trigger'));
	// visible window is 1400..1800: right edge 1800 - 8 - 272
	await vi.waitFor(() =>
		expect(document.querySelector<HTMLElement>('.pop')?.style.left).toBe('1520px')
	);
	vi.stubGlobal('visualViewport', undefined);
});

test('DateRangePicker popover lives on the body, outside any clipping ancestor', async () => {
	// spec: app-shell / Date range picker within the viewport / Trigger at the right edge
	range();
	click(document.querySelector('.trigger'));
	await vi.waitFor(() => expect(document.querySelector('.pop')).not.toBeNull());
	expect(document.querySelector('.pop')!.parentElement).toBe(document.body);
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

test.each([
	['more room above', { top: 568, bottom: 600 }, true],
	['more room below', { top: 100, bottom: 132 }, false]
])('DateRangePicker opens %s', async (_n, t, above) => {
	// spec: activity-log / Sport filter picker / Popup stays in the viewport
	stubRects({ height: 300, width: 200 }, { ...t, left: 10 });
	range();
	click(document.querySelector('.trigger'));
	await vi.waitFor(() =>
		expect(document.querySelector<HTMLElement>('.pop')?.style.maxHeight).toBeTruthy()
	);
	expect(document.querySelector('.pop')?.classList.contains('above')).toBe(above);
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
});

test('Skeleton is a hidden block with the shared shimmer class', async () => {
	// spec: app-shell / Placeholder animation / Shimmer
	const Skeleton = (await import('./Skeleton.svelte')).default;
	render(Skeleton, { w: '4rem', h: '2rem' });
	const el = document.querySelector('.skeleton') as HTMLElement;
	expect(el.getAttribute('aria-hidden')).toBe('true');
	expect(el.style.width).toBe('4rem');
});

test('DateRangePicker closes and refocuses the trigger when focus leaves the popover', async () => {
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
	expect(document.activeElement).toBe(t);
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
