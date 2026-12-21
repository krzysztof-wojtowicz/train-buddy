import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { mount, unmount } from 'svelte';

vi.mock('#lib/FitnessChart.svelte', async () => ({
	default: (await import('./ChartStub.test.svelte')).default
}));
vi.mock('#lib/WellnessChart.svelte', async () => ({
	default: (await import('./ChartStub.test.svelte')).default
}));

import Page from './+page.svelte';
import { METRICS } from '#lib/metrics.js';

const day = (date: string, over: Record<string, unknown> = {}) => ({
	date,
	load: 0,
	ctl: 48.6,
	atl: 61.2,
	tsb: -12.6,
	hrv: 50,
	resting_hr: 50,
	sleep_s: 28800,
	...over
});

let routes: Record<string, (url: string) => unknown> = {};
const fetchMock = vi.fn((url: string) => {
	const key = Object.keys(routes).find((k) => url.startsWith(k));
	if (!key) throw new Error(`unexpected ${url}`);
	return Promise.resolve({ ok: true, json: () => Promise.resolve(routes[key](url)) });
});

let mounted: object[] = [];
beforeEach(() => {
	routes = {
		'/api/sync/status': () => ({ activity_count: 5 }),
		'/api/sports': () => [
			{ key: 'run', name: 'Run', family: 'run' },
			{ key: 'trail', name: 'Trail run', family: 'run' },
			{ key: 'ride', name: 'Ride', family: 'ride' },
			{ key: 'gym', name: 'Gym', family: 'gym' }
		],
		'/api/load/daily': (url) => {
			const q = new URLSearchParams(url.split('?')[1]);
			const n = (Date.parse(q.get('end')!) - Date.parse(q.get('start')!)) / 86400000;
			return Array.from({ length: n }, (_, i) =>
				day(new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10))
			);
		},
		'/api/load/weeks': () => []
	};
	vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
	fetchMock.mockClear();
});

const render = () => mounted.push(mount(Page, { target: document.body }));
const text = () => (document.body.textContent ?? '').replaceAll('\u00a0', ' ');
const urls = (prefix: string) =>
	fetchMock.mock.calls.map((c) => c[0]).filter((u) => u.startsWith(prefix));
const charts = () => [...document.querySelectorAll<HTMLElement>('[data-testid=chart]')];

test('today values', async () => {
	// spec: dashboard / Current form / Today's values
	render();
	await vi.waitFor(() => expect(text()).toContain('Fitness'));
	expect(text()).toContain('Fitness 49');
	expect(text()).toContain('Fatigue 61');
	expect(text()).toContain('Form -13');
});

test('default range', async () => {
	// spec: dashboard / Fitness chart / Default range
	render();
	await vi.waitFor(() => expect(urls('/api/load/daily')).toHaveLength(1));
	const q = new URLSearchParams(urls('/api/load/daily')[0].split('?')[1]);
	const ms = Date.parse(q.get('end')! + 'T00:00:00Z') - Date.parse(q.get('start')! + 'T00:00:00Z');
	expect(ms / 86400000).toBe(91);
});

test('change range', async () => {
	// spec: dashboard / Fitness chart / Change range
	render();
	await vi.waitFor(() => expect(charts()).toHaveLength(4));
	[...document.querySelectorAll('button')].find((b) => b.textContent === '1 year')!.click();
	await vi.waitFor(() => expect(urls('/api/load/daily')).toHaveLength(2));
	const q = new URLSearchParams(urls('/api/load/daily')[1].split('?')[1]);
	const ms = Date.parse(q.get('end')! + 'T00:00:00Z') - Date.parse(q.get('start')! + 'T00:00:00Z');
	expect(ms / 86400000).toBe(365);
	await vi.waitFor(() => expect(charts().map((c) => c.dataset.n)).toEqual(Array(4).fill('365')));
	expect(urls('/api/load/weeks')).toHaveLength(1);
});

test('gaps in wellness reach the chart', async () => {
	// spec: dashboard / Wellness trends / Gaps in wellness
	routes['/api/load/daily'] = () => [day('2026-12-19', { hrv: null }), day('2026-12-20')];
	render();
	await vi.waitFor(() => expect(charts()).toHaveLength(4));
	expect(charts().find((c) => c.dataset.label === 'HRV')!.dataset.values).toBe('[null,50]');
});

test('measure never recorded', async () => {
	// spec: dashboard / Wellness trends / Measure never recorded
	routes['/api/load/daily'] = () => [
		day('2026-12-19', { sleep_s: null }),
		day('2026-12-20', { sleep_s: null })
	];
	render();
	await vi.waitFor(() => expect(text()).toContain('No data'));
	expect(charts()).toHaveLength(3);
	expect(charts().some((c) => c.dataset.label === 'Sleep')).toBe(false);
});

const week = (week_start: string, over: Record<string, unknown> = {}) => ({
	week_start,
	moving_time_s: 0,
	load: 0,
	sports: [],
	...over
});

test('recent weeks listed', async () => {
	// spec: dashboard / Weekly totals by sport / Recent weeks listed
	routes['/api/load/weeks'] = () =>
		Array.from({ length: 8 }, (_, i) =>
			week(new Date(Date.UTC(2026, 11, 14 - 7 * i)).toISOString().slice(0, 10), {
				moving_time_s: i === 0 ? 3600 : 0,
				load: i === 0 ? 80 : 0,
				sports: i === 0 ? [{ sport_key: 'run', moving_time_s: 3600, load: 80 }] : []
			})
		);
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('.weeks > li')).toHaveLength(8));
	expect(urls('/api/load/weeks')[0]).toMatch(/until=\d{4}-\d\d-\d\d&count=8$/);
	expect(text()).toContain('14–20 Dec');
	expect(text()).toContain('Run 1 h 0 min 80');
	expect(document.querySelector('.cols')?.textContent).toBe('TimeLoad');
});

test('week without training', async () => {
	// spec: dashboard / Weekly totals by sport / Week without training
	routes['/api/load/weeks'] = () => [week('2026-12-14')];
	render();
	await vi.waitFor(() => expect(text()).toContain('14–20 Dec'));
	expect(text()).toContain('No training');
	expect(text()).toContain('0 s 0');
	expect(document.querySelector('.weeks li.rest')).not.toBeNull();
});

const bySeg = () =>
	[...document.querySelectorAll<HTMLElement>('.stack span')].map((e) => [
		e.style.width,
		e.style.background
	]);

test('segments by family', async () => {
	// spec: dashboard / Sport-colored weekly load / Segments by family
	routes['/api/load/weeks'] = () => [
		week('2026-12-14', {
			load: 300,
			sports: [
				{ sport_key: 'run', moving_time_s: 600, load: 150 },
				{ sport_key: 'trail', moving_time_s: 600, load: 30 },
				{ sport_key: 'ride', moving_time_s: 600, load: 120 }
			]
		})
	];
	render();
	await vi.waitFor(() => expect(bySeg()).toHaveLength(2));
	expect(bySeg()).toEqual([
		['60%', 'var(--sport-run)'],
		['40%', 'var(--sport-ride)']
	]);
	expect(document.querySelector('.stack')!.getAttribute('aria-hidden')).toBe('true');
	expect(document.querySelectorAll('.sport i')).toHaveLength(3);
});

test('week without load has no segments', async () => {
	// spec: dashboard / Sport-colored weekly load / Week without load
	routes['/api/load/weeks'] = () => [
		week('2026-12-14', { sports: [{ sport_key: 'run', moving_time_s: 600, load: 0 }] })
	];
	render();
	await vi.waitFor(() => expect(document.querySelector('.stack')).not.toBeNull());
	expect(bySeg()).toEqual([]);
});

test('legend lists present families', async () => {
	// spec: dashboard / Sport-colored weekly load / Legend lists present families
	routes['/api/load/weeks'] = () => [
		week('2026-12-14', {
			load: 20,
			sports: [
				{ sport_key: 'gym', moving_time_s: 600, load: 10 },
				{ sport_key: 'run', moving_time_s: 600, load: 10 }
			]
		})
	];
	render();
	await vi.waitFor(() => expect(document.querySelector('.legend')).not.toBeNull());
	await vi.waitFor(() => expect(document.querySelectorAll('.legend span')).toHaveLength(2));
	expect(document.querySelector('.legend')!.textContent).toBe('RunGym');
});

const tileDays = (ctlAgo: number | null) => {
	const d = new Date();
	const iso = (n: number) =>
		new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() - n)).toISOString().slice(0, 10);
	return [...(ctlAgo === null ? [] : [day(iso(7), { ctl: ctlAgo, atl: 61.4 })]), day(iso(0))];
};

test('change against last week', async () => {
	// spec: dashboard / Current form / Change against last week
	routes['/api/load/daily'] = () => tileDays(45.2);
	render();
	await vi.waitFor(() => expect(text()).toContain('Fitness 49 +3'));
	expect(text()).toContain('Fatigue 61 0');
});

test('no entry a week ago shows no change', async () => {
	// spec: dashboard / Current form / No entry a week ago
	routes['/api/load/daily'] = () => tileDays(null);
	render();
	await vi.waitFor(() => expect(text()).toContain('Fitness 49'));
	expect(document.querySelectorAll('.change')).toHaveLength(0);
});

test('form zone', async () => {
	// spec: dashboard / Current form / Form zone
	render();
	await vi.waitFor(() => expect(text()).toContain('Form -13 0 Optimal'));
});

test('latest value shown', async () => {
	// spec: dashboard / Latest wellness value / Latest value shown
	routes['/api/load/daily'] = () => [
		day('2026-12-18', { hrv: 62 }),
		day('2026-12-19', { hrv: null }),
		day('2026-12-20', { hrv: null })
	];
	render();
	await vi.waitFor(() => expect(text()).toContain('HRV 62 ms'));
	expect(text()).toContain('Sleep 8 h 0 min');
});

test('latest value follows the range', async () => {
	// spec: dashboard / Latest wellness value / Latest value follows the range
	routes['/api/load/daily'] = (url) => {
		const n =
			(Date.parse(url.match(/end=([\d-]+)/)![1]) - Date.parse(url.match(/start=([\d-]+)/)![1])) /
			86400000;
		return [day('2026-12-19', { hrv: n > 100 ? 70 : 62 })];
	};
	render();
	await vi.waitFor(() => expect(text()).toContain('HRV 62 ms'));
	clickRange('1 year');
	await vi.waitFor(() => expect(text()).toContain('HRV 70 ms'));
});

test('no activities', async () => {
	// spec: dashboard / Dashboard empty state / No activities
	routes['/api/sync/status'] = () => ({ activity_count: 0 });
	render();
	await vi.waitFor(() => expect(document.querySelector('a[href$="/settings"]')).not.toBeNull());
	expect(charts()).toHaveLength(0);
	expect(urls('/api/load')).toHaveLength(0);
});

test('API failure shows no charts and does not throw', async () => {
	// spec: dashboard / failure path (edge)
	routes['/api/load/daily'] = () => {
		throw new Error('boom');
	};
	render();
	await vi.waitFor(() => expect(urls('/api/load/daily')).toHaveLength(1));
	await vi.waitFor(() => expect(document.querySelector('[role=alert]')).not.toBeNull());
	expect(charts()).toHaveLength(0);
});

const clickRange = (label: string) =>
	[...document.querySelectorAll('button')].find((b) => b.textContent === label)!.click();
// drain the microtask queue so a released stale response has been handled
const flush = async () => {
	for (let i = 0; i < 20; i++) await Promise.resolve();
};
const sizes = () => charts().map((c) => c.dataset.n);

test('stale range response is dropped', async () => {
	// spec: dashboard / Fitness chart / Change range (edge: out-of-order responses)
	const base = routes['/api/load/daily'];
	let release!: () => void;
	const slow = new Promise<void>((r) => (release = r));
	let calls = 0;
	routes['/api/load/daily'] = (url) => (++calls === 2 ? slow.then(() => base(url)) : base(url));
	render();
	await vi.waitFor(() => expect(sizes()).toEqual(Array(4).fill('91')));
	clickRange('1 year'); // slow
	clickRange('6 weeks'); // fast, newer
	await vi.waitFor(() => expect(sizes()).toEqual(Array(4).fill('42')));
	release();
	await flush();
	expect(sizes()).toEqual(Array(4).fill('42'));
});

test('range change failure keeps data and buttons, then recovers', async () => {
	// spec: dashboard / Fitness chart / Change range (edge: failure path)
	const base = routes['/api/load/daily'];
	let fail = false;
	routes['/api/load/daily'] = (url) => {
		if (fail) throw new Error('boom');
		return base(url);
	};
	render();
	await vi.waitFor(() => expect(sizes()).toEqual(Array(4).fill('91')));
	fail = true;
	clickRange('1 year');
	await vi.waitFor(() => expect(text()).toContain('Could not load this range.'));
	expect(text()).not.toContain('Could not load the dashboard.');
	expect(document.querySelectorAll('[aria-label=Range] button')).toHaveLength(3);
	expect(sizes()).toEqual(Array(4).fill('91'));
	fail = false;
	clickRange('6 weeks');
	await vi.waitFor(() => expect(text()).not.toContain('Could not load this range.'));
	await vi.waitFor(() => expect(sizes()).toEqual(Array(4).fill('42')));
});

test('stale range failure is ignored', async () => {
	// spec: dashboard / Fitness chart / Change range (edge: older request rejects late)
	const base = routes['/api/load/daily'];
	let fail!: () => void;
	const slow = new Promise<void>((_, rej) => (fail = () => rej(new Error('boom'))));
	let calls = 0;
	routes['/api/load/daily'] = (url) => (++calls === 2 ? slow : base(url));
	render();
	await vi.waitFor(() => expect(sizes()).toEqual(Array(4).fill('91')));
	clickRange('1 year'); // slow, will fail
	clickRange('6 weeks');
	await vi.waitFor(() => expect(sizes()).toEqual(Array(4).fill('42')));
	fail();
	await flush();
	expect(text()).not.toContain('Could not load this range.');
	expect(sizes()).toEqual(Array(4).fill('42'));
});

test('pick a chart range', async () => {
	// spec: app-shell / Shared single-choice toggle / Pick a chart range
	render();
	await vi.waitFor(() => expect(charts()).toHaveLength(4));
	clickRange('1 year');
	const on = () => [...document.querySelectorAll('[aria-pressed=true]')].map((b) => b.textContent);
	await vi.waitFor(() => expect(on()).toEqual(['1 year']));
	await vi.waitFor(() => expect(sizes()).toEqual(Array(4).fill('365')));
});

test('range error is an alert', async () => {
	// spec: app-shell / Status messages / Error message
	const base = routes['/api/load/daily'];
	routes['/api/load/daily'] = (url) => {
		if (fail) throw new Error('x');
		return base(url);
	};
	let fail = false;
	render();
	await vi.waitFor(() => expect(charts()).toHaveLength(4));
	fail = true;
	clickRange('1 year');
	await vi.waitFor(() =>
		expect(document.querySelector('[role=alert]')!.textContent).toContain('this range')
	);
});

const changeColor = (label: string) =>
	[...document.querySelectorAll<HTMLElement>('.tiles > div')]
		.find((t) => t.querySelector('dt')?.textContent === label)!
		.querySelector<HTMLElement>('.change')!.style.color;
const twoDays = (a: Record<string, unknown>, b: Record<string, unknown>) => {
	routes['/api/load/daily'] = () => [day('2026-12-13', a), day('2026-12-20', b)];
};

test('toggle in the header', async () => {
	// spec: dashboard / Page-wide range toggle / Toggle in the header
	render();
	await vi.waitFor(() => expect(charts()).toHaveLength(4));
	const header = document.querySelector('header')!;
	expect(header.querySelector('h1')?.textContent).toBe('Dashboard');
	expect(header.textContent).toContain('1 year');
	expect(document.querySelector('.card')!.contains(header)).toBe(false);
});

test('fitness rises', async () => {
	// spec: dashboard / Colored form changes / Fitness rises
	twoDays({ ctl: 45 }, { ctl: 48 });
	render();
	await vi.waitFor(() => expect(changeColor('Fitness')).toBe('var(--success)'));
});

test('fatigue ramps sharply', async () => {
	// spec: dashboard / Colored form changes / Fatigue ramps sharply
	twoDays({ atl: 50 }, { atl: 62 });
	render();
	await vi.waitFor(() => expect(changeColor('Fatigue')).toBe('var(--warning)'));
});

test('form moves deeper into high risk', async () => {
	// spec: dashboard / Colored form changes / Form moves deeper into high risk
	twoDays({ tsb: -32 }, { tsb: -38 });
	render();
	await vi.waitFor(() => expect(changeColor('Form')).toBe('var(--danger)'));
});

test('one card per metric', async () => {
	// one card per METRICS entry (design D5)
	render();
	await vi.waitFor(() => expect(charts()).toHaveLength(4));
	expect(document.querySelectorAll('.wellness > section')).toHaveLength(METRICS.length);
});
