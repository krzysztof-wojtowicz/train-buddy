import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

vi.mock('#lib/FitnessChart.svelte', async () => ({
	default: (await import('./ChartStub.test.svelte')).default
}));

import Page from './+page.svelte';
import source from './+page.svelte?raw';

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
		'/api/goals': () => ({
			current: { ftp: null, run_pace: null, swim_pace: null, fitness: null, weekly_time_s: null },
			goals: []
		}),
		'/api/season/events': () => [],
		'/api/check-in': () => ({ updated_at: null }),
		'/api/plan/weeks': () => [], // the form widget's 3 weeks and the calendar's 6
		'/api/readiness': () => ({ score: 79, level: 'Ready', provisional: false }),
		'/api/wellness/recovery': () => ({
			hrv: 55,
			resting_hr: 50,
			sleep_7d_s: 25800,
			hrv_range: { low: 46, high: 58, source: 'baseline' },
			hrv_7d: 52.2,
			hrv_mean_60d: 52,
			hrv_sd_60d: 6,
			rhr_7d: 51.6,
			rhr_mean_60d: 49.4,
			rhr_sd_60d: 2,
			sleep: { date: '2026-12-20', seconds: 23700, score: 77 }
		}),
		'/api/sync/status': () => ({ activity_count: 5 }),
		'/api/sports': () => [
			{ key: 'run', name: 'Run', family: 'run', has_gps: true },
			{ key: 'trail_run', name: 'Trail run', family: 'run', has_gps: true },
			{ key: 'orienteering', name: 'Orienteering', family: 'run', has_gps: true },
			{ key: 'indoor', name: 'Indoor ride', family: 'ride', has_gps: false },
			{ key: 'ride', name: 'Ride', family: 'ride' },
			{ key: 'gravel_ride', name: 'Gravel ride', family: 'ride', has_gps: true },
			{ key: 'gym', name: 'Gym', family: 'gym' }
		],
		'/api/activities': () => ({
			items: [
				{
					id: 'a1',
					name: 'Morning Run',
					start_time: '2026-12-20T07:00:00Z',
					utc_offset_s: 3600,
					sport_key: 'run',
					distance_m: 10200,
					moving_time_s: 3120,
					track: [
						[0, 32],
						[48, 10],
						[96, 32]
					],
					profile: [{ type: 'interval', duration_s: 60, intensity: 0.8 }],
					load: 64,
					load_method: 'hr'
				}
			],
			has_more: false
		}),
		'/api/load/daily': (url) => {
			const q = new URLSearchParams(url.split('?')[1]);
			const n = (Date.parse(q.get('end')!) - Date.parse(q.get('start')!)) / 86400000;
			return Array.from({ length: n }, (_, i) =>
				day(new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10))
			);
		},
		'/api/load/weeks': () => [
			{ week_start: '2026-12-14', moving_time_s: 0, distance_m: null, load: 0, sports: [] }
		]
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
	expect(charts()).toHaveLength(1); // the HRV, resting HR and sleep charts are gone
});

test('default range', async () => {
	// spec: dashboard / Fitness chart / Default range
	render();
	await vi.waitFor(() => expect(urls('/api/load/daily')).toHaveLength(1));
	const q = new URLSearchParams(urls('/api/load/daily')[0].split('?')[1]);
	const ms = Date.parse(q.get('end')! + 'T00:00:00Z') - Date.parse(q.get('start')! + 'T00:00:00Z');
	expect(ms / 86400000).toBe(28);
});

test('change range', async () => {
	// spec: dashboard / Fitness chart / Change range
	render();
	await vi.waitFor(() => expect(charts()).toHaveLength(1));
	[...document.querySelectorAll('button')].find((b) => b.textContent === '1 year')!.click();
	await vi.waitFor(() => expect(urls('/api/load/daily')).toHaveLength(2));
	const q = new URLSearchParams(urls('/api/load/daily')[1].split('?')[1]);
	const ms = Date.parse(q.get('end')! + 'T00:00:00Z') - Date.parse(q.get('start')! + 'T00:00:00Z');
	expect(ms / 86400000).toBe(365);
	await vi.waitFor(() => expect(charts().map((c) => c.dataset.n)).toEqual(Array(1).fill('365')));
	expect(urls('/api/load/weeks')).toHaveLength(1);
});

const week = (week_start: string, over: Record<string, unknown> = {}) => ({
	week_start,
	moving_time_s: 0,
	distance_m: null,
	load: 0,
	sports: [],
	...over
});

// Wednesday 23 Dec 2026: the current week starts Monday 21 Dec, so last week is 14-20 Dec
const clock = () => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 12) });
afterEach(() => vi.useRealTimers());
const weekCard = () => document.querySelector('.dash-week')!;

test('last week by default', async () => {
	// spec: dashboard / Week totals by sport / Last week by default
	clock();
	routes['/api/load/weeks'] = () => [
		week('2026-12-14', {
			moving_time_s: 3600,
			distance_m: 10000,
			load: 80,
			sports: [{ sport_key: 'run', moving_time_s: 3600, distance_m: 10000, load: 80 }]
		})
	];
	render();
	await vi.waitFor(() => expect(weekCard().textContent).toContain('Total'));
	expect(urls('/api/load/weeks')).toEqual(['/api/load/weeks?until=2026-12-20&count=1']);
	expect(text()).toContain('Total 1 h 0 min 10.0 km 80');
	expect(text()).toContain('All run 1 h 0 min 10.0 km 80');
	expect(document.querySelector('.cols, .legend')).toBeNull();
});

test('previous arrow loads the week before', async () => {
	// spec: dashboard / Week picker controls / Previous week by arrow
	clock();
	routes['/api/load/weeks'] = (url) => [week(url.includes('12-20') ? '2026-12-14' : '2026-12-07')];
	render();
	await vi.waitFor(() => expect(weekCard().textContent).toContain('Last week'));
	document.querySelector<HTMLElement>('[aria-label="Previous week"]')!.click();
	await vi.waitFor(() => expect(weekCard().textContent).toContain('7–13 Dec'));
	expect(urls('/api/load/weeks')[1]).toBe('/api/load/weeks?until=2026-12-13&count=1');
});

test('stale week response is dropped and a failure keeps the card', async () => {
	// spec: dashboard / Week picker controls (edge: out-of-order and failed responses)
	clock();
	let release!: () => void;
	const slow = new Promise<void>((r) => (release = r));
	let calls = 0;
	routes['/api/load/weeks'] = (url) => {
		calls++;
		if (calls === 2) return slow.then(() => [week('2026-12-07')]);
		if (calls === 4) throw new Error('boom');
		return [week(url.includes('12-20') ? '2026-12-14' : '2026-11-30')];
	};
	render();
	await vi.waitFor(() => expect(weekCard().textContent).toContain('Last week'));
	const prev = () => document.querySelector<HTMLElement>('[aria-label="Previous week"]')!;
	prev().click(); // slow
	prev().click(); // newer
	await vi.waitFor(() => expect(weekCard().textContent).toContain('30 Nov'));
	release();
	await flush();
	expect(weekCard().textContent).toContain('30 Nov');
	prev().click(); // fails
	await vi.waitFor(() => expect(text()).toContain('Could not load this week'));
	expect(weekCard().textContent).toContain('30 Nov');
});

test('week without training', async () => {
	// spec: dashboard / Week totals by sport / Week without training
	routes['/api/load/weeks'] = () => [week('2026-12-14')];
	render();
	await vi.waitFor(() => expect(text()).toContain('Total'));
	expect(text()).toContain('No training');
	expect(text()).toContain('Total 0 s – 0');
});

test('distance by sport', async () => {
	// spec: dashboard / Week totals by sport / Distance by sport
	routes['/api/load/weeks'] = () => [
		week('2026-12-14', {
			distance_m: 67000,
			sports: [
				{ sport_key: 'run', moving_time_s: 300, distance_m: 10000, load: 1 },
				{ sport_key: 'trail_run', moving_time_s: 300, distance_m: 12000, load: 1 },
				{ sport_key: 'ride', moving_time_s: 600, distance_m: 45000, load: 1 }
			]
		})
	];
	render();
	await vi.waitFor(() => expect(text()).toContain('Total 0 s 67.0 km'));
	expect(text()).toContain('All run 10 min 22.0 km');
	expect(text()).toContain('All ride 10 min 45.0 km');
});

test('sport without distance', async () => {
	// spec: dashboard / Week totals by sport / Sport without distance
	routes['/api/load/weeks'] = () => [
		week('2026-12-14', {
			sports: [{ sport_key: 'gym', moving_time_s: 600, distance_m: null, load: 5 }]
		})
	];
	render();
	await vi.waitFor(() => expect(text()).toContain('Other 10 min – 5'));
});

const recoveryCard = async (contains: string) => {
	render();
	await vi.waitFor(() => expect(text()).toContain(contains));
	const card = document.querySelector('.a-rest')!.children[0];
	return () => (card.textContent ?? '').replaceAll('\u00a0', ' ').replace(/\s+/g, ' ');
};

test('recovery card shows newest values, averages and states', async () => {
	// spec: dashboard / Recovery card / Recovery shown
	const shown = await recoveryCard('Balanced');
	for (const part of [
		'HRV 55 ms 7-day avg 52 Balanced',
		'Resting HR 50 bpm 7-day avg 52 +2 vs normal',
		'Sleep 6 h 35 min 7-day avg 7 h 10 min Score 77'
	])
		expect(shown()).toContain(part);
});

test('recovery card without data shows dashes', async () => {
	// spec: dashboard / Recovery card / Recovery without data
	const full = routes['/api/wellness/recovery'];
	routes['/api/wellness/recovery'] = (url) => ({
		...(full(url) as object),
		hrv: null,
		hrv_7d: null,
		hrv_range: null,
		sleep: null,
		sleep_7d_s: null
	});
	const shown = await recoveryCard('vs normal');
	expect(shown()).toContain('HRV – Resting HR');
	expect(shown()).toMatch(/Sleep – ?$/);
});

test('readiness is the main figure of the recovery card', async () => {
	// spec: dashboard / Recovery card / Score shown
	const shown = await recoveryCard('Ready');
	expect(shown()).toContain('79 Ready');
	expect(shown()).not.toContain('Provisional');
});

test('a provisional score is marked', async () => {
	// spec: dashboard / Recovery card / Provisional
	routes['/api/readiness'] = () => ({ score: 68, level: 'Moderate', provisional: true });
	const shown = await recoveryCard('Moderate');
	expect(shown()).toContain('68 Moderate Provisional');
	expect(document.querySelector('.a-rest [role=meter]')?.getAttribute('aria-valuetext')).toBe(
		'68 out of 100, Moderate, Provisional'
	);
});

test('without a score the card shows a dash and no mark', async () => {
	// spec: dashboard / Recovery card / Score shown (no score)
	routes['/api/readiness'] = () => ({ score: null, level: null, provisional: true });
	const shown = await recoveryCard('Balanced');
	await vi.waitFor(() => expect(shown()).toContain('Recovery – HRV 55 ms'));
	expect(shown()).not.toContain('Provisional');
});

test('without readiness the recovery values stay', async () => {
	// spec: dashboard / Recovery card / Readiness unavailable
	routes['/api/readiness'] = () => {
		throw new Error('boom');
	};
	const shown = await recoveryCard('Balanced');
	await vi.waitFor(() => expect(shown()).toContain('Recovery – HRV 55 ms'));
});

test('recovery card opens Health', async () => {
	// spec: dashboard / Recovery card / Open Health from the Dashboard
	render();
	await vi.waitFor(() => expect(text()).toContain('Balanced'));
	const card = document.querySelector('.a-rest')!.children[0];
	expect(card.tagName).toBe('A');
	expect(card.getAttribute('href')).toBe('/health');
});

test('stacked on a phone: the DOM order is the reading order', async () => {
	// spec: dashboard / Dashboard column layout / Stacked on a phone (DOM order; widths manual in 9.2)
	render();
	await vi.waitFor(() => expect(text()).toContain('Balanced'));
	await vi.waitFor(() => expect(document.querySelector('.pair')!.children).toHaveLength(2));
	const [formArea, rest, calendar, goals] = document.querySelector('.widgets')!.children;
	const form = formArea.children[0];
	const [recovery, pair, weekly] = rest.children;
	expect(form.classList).toContain('form-widget');
	expect(recovery.textContent).toContain('HRV');
	expect(pair.children[0].getAttribute('href')).toBe('/activities/a1');
	expect(pair.children[1].textContent).toContain('Next workout');
	expect(weekly.classList).toContain('dash-week');
	expect(calendar.children[0].classList).toContain('month-cal');
	expect(goals.children[0].classList).toContain('goals-card');
});

const bySeg = () =>
	[...document.querySelectorAll<HTMLElement>('.stack span')].map((e) => [
		e.style.width,
		e.style.background
	]);

test('segments by group', async () => {
	// spec: dashboard / Week sport groups / Segments by group
	routes['/api/load/weeks'] = () => [
		week('2026-12-14', {
			load: 300,
			sports: [
				{ sport_key: 'run', moving_time_s: 600, load: 150 },
				{ sport_key: 'trail_run', moving_time_s: 600, load: 30 },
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
});

test('sport rows carry group color', async () => {
	// spec: dashboard / Week sport groups / Orienteering on its own
	routes['/api/load/weeks'] = () => [
		week('2026-12-14', {
			load: 30,
			sports: [{ sport_key: 'orienteering', moving_time_s: 600, load: 30 }]
		})
	];
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('.sport i')).toHaveLength(1));
	expect(document.querySelector<HTMLElement>('.sport i')!.style.background).toBe(
		'var(--sport-orienteering)'
	);
	// a name cut by the ellipsis stays readable
	expect(document.querySelector('.sport .name span')!.getAttribute('title')).toBe('Orienteering');
});

test('week without load has no segments', async () => {
	// spec: dashboard / Week sport groups (edge: week without load)
	routes['/api/load/weeks'] = () => [
		week('2026-12-14', { sports: [{ sport_key: 'run', moving_time_s: 600, load: 0 }] })
	];
	render();
	await vi.waitFor(() => expect(document.querySelector('.stack')).not.toBeNull());
	expect(bySeg()).toEqual([]);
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

test('change reference shown', async () => {
	// spec: dashboard / Current form / Change reference shown
	routes['/api/load/daily'] = () => tileDays(45.2);
	render();
	await vi.waitFor(() => expect(document.querySelector('.tiles dd .change')).not.toBeNull());
	expect(document.querySelector('.tiles dd .change')!.textContent).toContain('vs 7d');
});

test('a change under half a point shows 0', async () => {
	// spec: dashboard / Current form / No change
	twoDays({ atl: 61 }, { atl: 60.6 });
	render();
	await vi.waitFor(() =>
		expect(document.querySelectorAll('.tiles .change')[1]?.textContent).toMatch(/^\s*0\s+vs 7d/)
	);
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
	await vi.waitFor(() => expect(text()).toContain('Form -13 0 vs 7d Optimal'));
});

test('no activities', async () => {
	// spec: dashboard / Dashboard empty state / No activities
	routes['/api/sync/status'] = () => ({ activity_count: 0 });
	render();
	await vi.waitFor(() => expect(text()).toContain('No activities yet'));
	expect(charts()).toHaveLength(0);
	expect(document.querySelector('[aria-label=Range]')).toBeNull();
	expect(urls('/api/load')).toHaveLength(0);
});

test('API failure shows no charts and does not throw', async () => {
	// edge: failure path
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
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('28')));
	clickRange('1 year'); // slow
	clickRange('3 months'); // fast, newer
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('91')));
	release();
	await flush();
	expect(sizes()).toEqual(Array(1).fill('91'));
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
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('28')));
	fail = true;
	clickRange('1 year');
	await vi.waitFor(() => expect(text()).toContain('Could not load this range.'));
	expect(text()).not.toContain('Could not load the dashboard.');
	expect(document.querySelectorAll('[aria-label=Range] button')).toHaveLength(3);
	expect(sizes()).toEqual(Array(1).fill('28'));
	fail = false;
	clickRange('3 months');
	await vi.waitFor(() => expect(text()).not.toContain('Could not load this range.'));
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('91')));
});

test('stale range failure is ignored', async () => {
	// spec: dashboard / Fitness chart / Change range (edge: older request rejects late)
	const base = routes['/api/load/daily'];
	let fail!: () => void;
	const slow = new Promise<void>((_, rej) => (fail = () => rej(new Error('boom'))));
	let calls = 0;
	routes['/api/load/daily'] = (url) => (++calls === 2 ? slow : base(url));
	render();
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('28')));
	clickRange('1 year'); // slow, will fail
	clickRange('3 months');
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('91')));
	fail();
	await flush();
	expect(text()).not.toContain('Could not load this range.');
	expect(sizes()).toEqual(Array(1).fill('91'));
});

test('pick a chart range', async () => {
	// spec: app-shell / Shared single-choice toggle / Pick a chart range
	render();
	await vi.waitFor(() => expect(charts()).toHaveLength(1));
	clickRange('1 year');
	const on = () => [...document.querySelectorAll('[aria-pressed=true]')].map((b) => b.textContent);
	await vi.waitFor(() => expect(on()).toEqual(['1 year']));
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('365')));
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
	await vi.waitFor(() => expect(charts()).toHaveLength(1));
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
	// spec: dashboard / Fitness chart / Toggle in the header
	render();
	await vi.waitFor(() => expect(charts()).toHaveLength(1));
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

test('first week load fails and the picker retries', async () => {
	// spec: dashboard / Week picker controls (edge: first load failed, picker stays usable)
	clock();
	let fail = true;
	routes['/api/load/weeks'] = () => {
		if (fail) throw new Error('boom');
		return [week('2026-12-07')];
	};
	render();
	await vi.waitFor(() => expect(text()).toContain('Could not load this week'));
	fail = false;
	document.querySelector<HTMLElement>('[aria-label="Previous week"]')!.click();
	await vi.waitFor(() => expect(weekCard().textContent).toContain('7–13 Dec'));
	expect(text()).not.toContain('Could not load this week');
});

test('newest activity shown', async () => {
	// spec: dashboard / Last activity card / Newest activity shown
	render();
	await vi.waitFor(() =>
		expect(document.querySelector('.a-rest a[href^="/activities"]')).not.toBeNull()
	);
	const a = document.querySelector<HTMLElement>('.a-rest a[href^="/activities"]')!;
	expect(a.textContent.replaceAll('\u00a0', ' ')).toMatch(
		/Morning Run Sun, 20 Dec 2026 52 min.*10\.2 km.*64/
	);
	expect(a.textContent).not.toMatch(/\d:\d\d/); // no time of day
	expect(a.querySelector<HTMLElement>('i')!.style.background).toBe('var(--sport-run)');
});

test('spec: dashboard / Last activity card / Gravel icon on Last activity', async () => {
	const base = routes['/api/activities']('') as { items: object[] };
	routes['/api/activities'] = () => ({ items: [{ ...base.items[0], sport_key: 'gravel_ride' }] });
	render();
	await vi.waitFor(() =>
		expect(document.querySelector('.a-rest a[href^="/activities"]')).not.toBeNull()
	);
	const icon = document.querySelector<HTMLElement>('.a-rest a [data-sport-icon]')!;
	expect(icon.dataset.sportIcon).toBe('gravel_ride');
	expect(icon.parentElement!.style.color).toBe('var(--sport-ride)');
	expect(document.querySelector<HTMLElement>('.a-rest a i')!.style.background).toBe(
		'var(--sport-ride)'
	);
});

test('card opens the activity', async () => {
	// spec: dashboard / Last activity card / Card opens the activity
	render();
	await vi.waitFor(() =>
		expect(document.querySelector('.a-rest a[href^="/activities"]')).not.toBeNull()
	);
	expect(document.querySelector('.a-rest a[href^="/activities"]')!.getAttribute('href')).toBe(
		'/activities/a1'
	);
});

test('activity without distance', async () => {
	// spec: dashboard / Last activity card / Activity without distance
	const base = routes['/api/activities']('') as { items: object[] };
	routes['/api/activities'] = () => ({ items: [{ ...base.items[0], distance_m: null }] });
	render();
	await vi.waitFor(() =>
		expect(document.querySelector('.a-rest a[href^="/activities"]')).not.toBeNull()
	);
	const t = (
		document.querySelector('.a-rest a[href^="/activities"]')!.textContent ?? ''
	).replaceAll('\u00a0', ' ');
	expect(t).toContain('52 min');
	expect(t).not.toMatch(/km/);
});

test('spec: dashboard / Last activity card / Track thumbnail', async () => {
	render();
	await vi.waitFor(() =>
		expect(document.querySelector('.a-rest a svg[aria-label=Track] polyline')).not.toBeNull()
	);
	const line = document.querySelector('.a-rest a svg[aria-label=Track] polyline')!;
	expect(line.getAttribute('points')).toBe('0,32 48,10 96,32');
	expect(line.getAttribute('stroke')).toBe('var(--sport-run)');
	const prof = document.querySelector('.a-rest a svg[aria-label="Workout profile"]')!;
	expect(
		prof.compareDocumentPosition(document.querySelector('.a-rest a svg[aria-label=Track]')!) &
			Node.DOCUMENT_POSITION_FOLLOWING
	).toBeTruthy();
	expect(urls('/api/activities/a1/streams')).toHaveLength(0);
});

test('spec: dashboard / Last activity card / No track', async () => {
	const base = routes['/api/activities']('') as { items: object[] };
	routes['/api/activities'] = () => ({
		items: [{ ...base.items[0], sport_key: 'indoor', track: null }]
	});
	render();
	await vi.waitFor(() =>
		expect(document.querySelector('.a-rest a[href^="/activities"]')).not.toBeNull()
	);
	await flush();
	expect(document.querySelector('.a-rest a svg[aria-label=Track]')).toBeNull();
	expect(document.querySelector('.a-rest a svg[aria-label="Workout profile"]')).not.toBeNull();
	expect(urls('/api/activities/a1/streams')).toHaveLength(0);
});

test('totals and group rows share the planner header set', async () => {
	// spec: dashboard / Week totals by sport / Set like the Planner header
	routes['/api/load/weeks'] = () => [
		week('2026-12-14', {
			moving_time_s: 18600,
			distance_m: 98000,
			load: 320,
			sports: [{ sport_key: 'ride', moving_time_s: 18600, distance_m: 98000, load: 320 }]
		})
	];
	render();
	await vi.waitFor(() => expect(text()).toContain('Total 5 h 10 min 98.0 km 320'));
	const rows = [...weekCard().querySelectorAll('.row.totals, .row.sport')];
	expect(rows.length).toBe(2);
	for (const r of rows) {
		expect(r.querySelectorAll('.set.aligned .g').length).toBe(3);
		expect(r.querySelector('.g.ld')!.textContent).toMatch(/^\d+$/);
	}
});

const skeletons = (el: Element) => el.querySelectorAll('.skeleton').length;
const deferred = <T>() => {
	let resolve!: (v: T) => void;
	const promise = new Promise<T>((r) => (resolve = r));
	return { promise, resolve };
};

test('dashboard loading shows a placeholder per region and no spinner', async () => {
	// spec: app-shell / Skeleton placeholders / Dashboard loading
	const gate = deferred<unknown>();
	routes['/api/load/daily'] = () => gate.promise;
	routes['/api/load/weeks'] = () => gate.promise;
	routes['/api/wellness/recovery'] = () => gate.promise;
	routes['/api/plan/weeks'] = () => gate.promise;
	render();
	await vi.waitFor(() => expect(urls('/api/load/daily')).toHaveLength(1));
	expect(document.querySelectorAll('.tiles .skeleton').length).toBeGreaterThanOrEqual(3);
	for (const region of ['.recovery-skeleton', '.tile-skeleton', '.dash-week', '.month-cal'])
		expect(skeletons(document.querySelector(region)!), region).toBeGreaterThan(0);
	expect(skeletons(document.querySelector('.form-widget')!)).toBeGreaterThan(3); // chart area too
	expect(document.querySelector('[role=progressbar], .spinner')).toBeNull();
});

test('recovery arrives in place of its placeholder, the others keep theirs', async () => {
	// spec: app-shell / Content replaces its placeholder / Content arrives in place
	const gate = deferred<unknown>();
	routes['/api/load/daily'] = () => gate.promise;
	routes['/api/load/weeks'] = () => gate.promise;
	render();
	await vi.waitFor(() => expect(text()).toContain('HRV'));
	expect(document.querySelector('.recovery-skeleton')).toBeNull();
	expect(skeletons(document.querySelector('.tiles')!)).toBeGreaterThan(0);
	expect(skeletons(document.querySelector('.dash-week')!)).toBeGreaterThan(0);
});

test('a failed first week shows the error and no placeholder lines', async () => {
	// spec: app-shell / Content replaces its placeholder / Load fails (week card)
	routes['/api/load/weeks'] = () => {
		throw new Error('boom');
	};
	render();
	await vi.waitFor(() => expect(text()).toContain('Could not load this week'));
	expect(document.querySelector('.dash-week .skeleton')).toBeNull();
});

test('goals that cannot load leave the rest of the Dashboard working', async () => {
	// spec: goals / Goals card / Goals unavailable
	delete routes['/api/goals'];
	render();
	await vi.waitFor(() => expect(text()).toContain('Could not load goals'));
	await vi.waitFor(() => expect(text()).toContain('Balanced'));
	expect(text()).toContain('Fitness 49');
});

// Sunday 27 December 2026; the past runs daily to today, the plan covers the 3 weeks from 21 December
const sunday = () => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 27, 12) });
const isoDay = (n: number) => new Date(Date.UTC(2026, 11, n)).toISOString().slice(0, 10);
const past = (first: number) =>
	Array.from({ length: 28 - first }, (_, i) => day(isoDay(first + i), { load: 10 }));
const planDays = (over: Record<string, Record<string, unknown>> = {}) => {
	routes['/api/plan/weeks'] = () =>
		[0, 1, 2].map((w) => ({
			week_start: isoDay(21 + 7 * w),
			days: Array.from({ length: 7 }, (_, i) => {
				const date = isoDay(21 + 7 * w + i);
				return { date, load: 0, ctl: 40, atl: 30, tsb: 10, workouts: [], ...over[date] };
			})
		}));
};
const hover = (date: string | null) =>
	charts()[0].dispatchEvent(new CustomEvent('hover', { detail: date }));
const tile = (label: string) =>
	[...document.querySelectorAll('.tiles > div')].find(
		(t) => t.querySelector('dt')!.textContent.trim() === label
	)!;
const value = (label: string) => tile(label).querySelector('.value')!.textContent;
const values = () => ['Fitness', 'Fatigue', 'Form'].map(value);
const readout = () =>
	document.querySelector('.readout')!.textContent.replaceAll('\u00a0', ' ').replace(/\s+/g, ' ');
const projection = () =>
	JSON.parse(charts()[0].dataset.projection!) as { date: string; atl: number }[];
const planUrls = () => urls('/api/plan/weeks?').filter((u) => u.includes('count=3'));
const widget = async () => {
	render();
	await vi.waitFor(() => expect(planUrls()).toHaveLength(1));
	await vi.waitFor(() => expect(charts()).toHaveLength(1));
	await flush();
};

test('tiles, markers and chart share one card', async () => {
	// spec: dashboard / Fitness chart / One widget without legend
	await widget();
	const card = document.querySelector('.form-widget')!;
	expect(card.querySelectorAll('.tiles > div')).toHaveLength(3);
	expect(card.querySelector('[data-testid=chart]')).not.toBeNull();
	expect(card.querySelector('.card')).toBeNull();
	expect(tile('Fatigue').querySelector<HTMLElement>('i')!.style.background).toBe(
		'var(--chart-fatigue)'
	);
});

test('the plan of 3 weeks reaches the chart as the 14 days after today', async () => {
	// spec: dashboard / Projected form on the chart / Planned load counts
	sunday();
	routes['/api/load/daily'] = () => past(1);
	planDays({ '2026-12-28': { load: 80, atl: 66 } });
	await widget();
	expect(planUrls()).toEqual(['/api/plan/weeks?from=2026-12-21&count=3&today=2026-12-27']);
	expect(projection()).toHaveLength(14);
	expect(projection()[0]).toMatchObject({ date: '2026-12-28', load: 80, atl: 66 });
	expect(projection().at(-1)!.date).toBe('2027-01-10');
});

test('from a Monday the projection stops 14 days ahead', async () => {
	// spec: dashboard / Projected form on the chart / Two weeks ahead (edge: week boundary)
	vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 21, 12) });
	routes['/api/load/daily'] = () => past(1).slice(0, 21); // ends on Monday the 21st
	planDays();
	await widget();
	expect(projection().map((d) => d.date)).toEqual(
		Array.from({ length: 14 }, (_, i) => isoDay(22 + i))
	);
});

test('a range picked after midnight does not repeat the first projected day', async () => {
	// spec: dashboard / Projected form on the chart / Two weeks ahead (edge: day rollover)
	sunday();
	routes['/api/load/daily'] = () => past(1);
	planDays();
	await widget();
	routes['/api/load/daily'] = () => [...past(1), day('2026-12-28')];
	clickRange('1 year');
	await vi.waitFor(() => expect(projection()[0].date).toBe('2026-12-29'));
});

test('plan unavailable shows the past only and today', async () => {
	// spec: dashboard / Projected form on the chart / Plan unavailable
	routes['/api/plan/weeks'] = (url) => {
		if (url.includes('count=3')) throw new Error('boom'); // the calendar's own request still works
		return [];
	};
	await widget();
	expect(projection()).toEqual([]);
	expect(values()).toEqual(['49', '61', '-13']);
	expect(document.querySelector('[role=alert]')).toBeNull();
});

test('hover a past day', async () => {
	// spec: dashboard / Chart hover drives the tiles / Hover a past day
	sunday();
	routes['/api/load/daily'] = () =>
		past(1).map((d) =>
			d.date === '2026-12-16' ? { ...d, ctl: 45.2, atl: 50.4, tsb: -5.2, load: 84 } : d
		);
	await widget();
	expect(readout()).toBe('Sun 27 Dec Load 10');
	hover('2026-12-16');
	await vi.waitFor(() => expect(values()).toEqual(['45', '50', '-5']));
	expect(readout()).toBe('Wed 16 Dec Load 84');
	expect(tile('Form').textContent).toContain('Grey zone');
	expect(tile('Fitness').querySelector('.change')!.textContent).toContain('-3'); // against 9 December
	expect(tile('Fitness').querySelector('dd')!.classList).not.toContain('projected');
});

test('hover a projected day', async () => {
	// spec: dashboard / Chart hover drives the tiles / Hover a projected day
	sunday();
	routes['/api/load/daily'] = () => past(1);
	planDays({ '2026-12-29': { load: 60, ctl: 52, atl: 55, tsb: -3 } });
	await widget();
	hover('2026-12-29');
	await vi.waitFor(() => expect(values()).toEqual(['52', '55', '-3']));
	expect(readout()).toBe('Tue 29 Dec Planned load 60');
	for (const dd of document.querySelectorAll('.tiles dd'))
		expect(dd.classList).toContain('projected');
});

test('pointer leaves the chart', async () => {
	// spec: dashboard / Chart hover drives the tiles / Pointer leaves the chart
	sunday();
	routes['/api/load/daily'] = () => past(1);
	planDays();
	await widget();
	hover('2026-12-31');
	await vi.waitFor(() => expect(values()).toEqual(['40', '30', '10']));
	hover(null);
	await vi.waitFor(() => expect(values()).toEqual(['49', '61', '-13']));
	expect(readout()).toBe('Sun 27 Dec Load 10');
	expect(document.querySelector('.tiles dd.projected')).toBeNull();
});

test('no day a week earlier', async () => {
	// spec: dashboard / Chart hover drives the tiles / No day a week earlier
	sunday();
	routes['/api/load/daily'] = () => past(1);
	await widget();
	hover('2026-12-03');
	await vi.waitFor(() => expect(readout()).toContain('Thu 3 Dec'));
	expect(values()).toEqual(['49', '61', '-13']);
	expect(document.querySelectorAll('.change')).toHaveLength(0);
	expect(document.querySelectorAll('.tiles .delta')).toHaveLength(3); // the space stays
});

const lastCard = () => document.querySelector('.a-rest a[href^="/activities"]')!;
const feedback = async (over: Record<string, unknown>) => {
	const base = routes['/api/activities']('') as { items: object[] };
	routes['/api/activities'] = () => ({ items: [{ ...base.items[0], ...over }] });
	render();
	await vi.waitFor(() => expect(lastCard()).not.toBeNull());
};

test('feedback shown', async () => {
	// spec: dashboard / Last activity card / Feedback shown
	await feedback({ rpe: 6, feel: 4 });
	expect(lastCard().textContent).toContain('6/10');
	expect(lastCard().querySelector('[data-feel="4"]')).not.toBeNull();
	expect(lastCard().textContent).not.toContain('not set');
});

test.each([
	['RPE only', 6, null],
	['feel only', null, 4]
])('feedback partly set: %s', async (_, rpe, feel) => {
	// spec: dashboard / Last activity card / Feedback partly set
	await feedback({ rpe, feel });
	expect(lastCard().textContent.includes('6/10')).toBe(rpe !== null);
	expect(lastCard().querySelector('[data-feel]') !== null).toBe(feel !== null);
	expect(lastCard().textContent).not.toContain('not set');
});

test('feedback not set', async () => {
	// spec: dashboard / Last activity card / Feedback not set
	await feedback({ rpe: null, feel: null });
	expect(lastCard().textContent).toContain('RPE and feel not set');
	// in the row of values, so the card is as high as its placeholder
	expect(lastCard().querySelector('.meta')!.textContent).toContain('not set');
});

const workout = (date: string, over: Record<string, unknown> = {}) => ({
	id: 1,
	date,
	sport_key: 'run',
	name: 'Tempo',
	note: '',
	steps: [],
	estimate: {
		duration_s: 3600,
		load: 70,
		segments: [{ type: 'interval', duration_s: 3600, intensity: 0.8 }]
	},
	duration_s: 3600,
	load: 70,
	pushed: false,
	status: 'planned',
	activity: null,
	...over
});
const nextCard = () =>
	[...document.querySelectorAll<HTMLElement>('.pair > a')].find((a) =>
		a.textContent.includes('Next workout')
	)!;
const nextText = () => nextCard().textContent.replaceAll('\u00a0', ' ').replace(/\s+/g, ' ');
const withPlan = async (over: Record<string, unknown[]>) => {
	sunday();
	planDays(
		Object.fromEntries(Object.entries(over).map(([date, workouts]) => [date, { workouts }]))
	);
	const base = routes['/api/plan/weeks'];
	routes['/api/plan/weeks'] = (url) =>
		(base(url) as { days: object[] }[]).map((w) => ({
			...w,
			days: w.days.map((d) => ({ workouts: [], unplanned: [], ...d }))
		}));
	render();
	await vi.waitFor(() => expect(nextCard()).toBeDefined());
};

test('workout today', async () => {
	// spec: dashboard / Next workout card / Workout today
	await withPlan({ '2026-12-27': [workout('2026-12-27')] });
	expect(nextText()).toMatch(/Tempo ?Today ?60 min ?70/);
	const icon = nextCard().querySelector<HTMLElement>('[data-sport-icon]')!;
	expect(icon.dataset.sportIcon).toBe('run');
	expect(icon.parentElement!.style.color).toBe('var(--sport-run)');
	expect(nextCard().querySelector('svg[aria-label="Workout profile"]')).not.toBeNull();
	expect(nextCard().getAttribute('href')).toBe('/planner?week=2026-12-21'); // a Sunday's Monday
});

test("today's workout is done", async () => {
	// spec: dashboard / Next workout card / Today's workout is done
	await withPlan({
		'2026-12-27': [workout('2026-12-27', { status: 'done' })],
		'2026-12-28': [workout('2026-12-28', { sport_key: 'ride', name: 'Endurance' })]
	});
	expect(nextText()).toMatch(/Endurance ?Tomorrow/);
});

test('the first planned workout wins, in date then API order', async () => {
	// spec: dashboard / Next workout card (edge: skipped and modified are not planned)
	await withPlan({
		'2026-12-27': [
			workout('2026-12-27', { name: 'Skipped', status: 'skipped' }),
			workout('2026-12-27', { name: 'Modified', status: 'modified' })
		],
		'2026-12-29': [
			workout('2026-12-29', { name: 'Zażółć 🏃' }),
			workout('2026-12-29', { name: 'Second' })
		],
		'2026-12-30': [workout('2026-12-30', { name: 'Later' })]
	});
	expect(nextText()).toContain('Zażółć 🏃');
	expect(nextText()).not.toMatch(/Skipped|Modified|Second|Later/);
});

test('open the plan', async () => {
	// spec: dashboard / Next workout card / Open the plan
	await withPlan({ '2027-01-06': [workout('2027-01-06')] });
	expect(nextCard().getAttribute('href')).toBe('/planner?week=2027-01-04');
	expect(nextText()).toContain('Wed, 6 Jan 2027');
});

test('workout without steps', async () => {
	// spec: dashboard / Next workout card / Workout without steps
	await withPlan({
		'2026-12-27': [workout('2026-12-27', { estimate: null, duration_s: null, load: null })]
	});
	expect(nextText()).toContain('Tempo');
	expect(nextText()).toContain('Today');
	expect(nextText()).not.toMatch(/min|70/);
	expect(nextCard().querySelector('svg[aria-label="Workout profile"]')).toBeNull();
});

test('a workout of unknown intensity shows no load', async () => {
	// spec: dashboard / Next workout card (load shown when known)
	await withPlan({ '2026-12-27': [workout('2026-12-27', { load: 0 })] });
	expect(nextText()).toContain('60 min');
	expect(nextCard().querySelector('.ld')).toBeNull();
});

test('nothing planned', async () => {
	// spec: dashboard / Next workout card / Nothing planned
	await withPlan({ '2026-12-22': [workout('2026-12-22')] }); // past days do not count
	expect(nextText()).toContain('Nothing planned');
	expect(nextCard().getAttribute('href')).toBe('/planner');
});

test('a failed plan shows no next workout card', async () => {
	// spec: dashboard / Next workout card (edge: plan unavailable, never "Nothing planned")
	routes['/api/plan/weeks'] = () => {
		throw new Error('boom');
	};
	render();
	await vi.waitFor(() => expect(document.querySelector('.pair > a')).not.toBeNull());
	await flush();
	expect(document.querySelector('.pair')!.children).toHaveLength(1);
	expect(text()).not.toContain('Nothing planned');
});

test('spec: dashboard / Equal column heights / One height in the first row', () => {
	// structure only; heights are checked by hand
	const css = source.replace(/\s+/g, ' ');
	expect(css).toContain("grid-template-areas: 'form cal' 'rest goals';");
	expect(css).toMatch(/\.a-goals \{[^}]*position: relative;[^}]*min-height: 18rem;/);
	expect(css).toMatch(/\.a-goals :global\(\.goals-card\) \{[^}]*position: absolute;/);
});

const todayButton = () => document.querySelector<HTMLAnchorElement>('header a[href$="/today"]')!;

test('Check-in open marks the Today button', async () => {
	// spec: dashboard / Open Today from the Dashboard / Check-in open
	render();
	await vi.waitFor(() =>
		expect(todayButton().getAttribute('aria-label')).toBe('Today, check-in open')
	);
	expect(todayButton().querySelector('.dot')).not.toBeNull();
});

test('Check-in done leaves the Today button unmarked', async () => {
	// spec: dashboard / Open Today from the Dashboard / Check-in done
	routes['/api/check-in'] = () => ({ updated_at: '2026-12-27T07:00:00Z' });
	render();
	await vi.waitFor(() => expect(text()).toContain('Recovery'));
	expect(urls('/api/check-in')).toHaveLength(1);
	expect(todayButton().getAttribute('aria-label')).toBeNull();
	expect(todayButton().querySelector('.dot')).toBeNull();
});

test('Dashboard loads: the range toggle is there from the start, disabled until the data arrives', async () => {
	// spec: dashboard / Header stays in place while loading / Dashboard loads (positions measured in group 7)
	const gate = deferred<unknown>();
	const daily = routes['/api/load/daily'];
	routes['/api/load/daily'] = () => gate.promise;
	render();
	flushSync();
	const range = () => [
		...document.querySelectorAll<HTMLButtonElement>('[aria-label=Range] button')
	];
	expect(range()).toHaveLength(3);
	expect(range().every((b) => b.disabled)).toBe(true);
	gate.resolve(daily('/api/load/daily?start=2026-01-01&end=2026-02-01'));
	await vi.waitFor(() => expect(range().some((b) => b.disabled)).toBe(false));
	expect(range()).toHaveLength(3);
});

test('a failed load hides the range toggle and keeps Today', async () => {
	// spec: dashboard / Header stays in place while loading (edge: failed load)
	routes['/api/load/daily'] = () => {
		throw new Error('boom');
	};
	render();
	await vi.waitFor(() => expect(text()).toContain('Could not load the dashboard.'));
	expect(document.querySelector('[aria-label=Range]')).toBeNull();
	expect(document.querySelector('header .btn')!.textContent).toContain('Today');
});

// manual: dashboard / Activity card layout / Narrow card (measured in a browser, group 7)
// manual: dashboard / Activity card layout / Wide card (measured in a browser, group 7)

// manual: dashboard / Recovery card / Layout by width (seen in a browser, group 8)
// manual: dashboard / Fitness chart / Header on a phone (measured in a browser, group 8)
