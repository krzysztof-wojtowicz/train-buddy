import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { mount, unmount } from 'svelte';

vi.mock('#lib/FitnessChart.svelte', async () => ({
	default: (await import('./ChartStub.test.svelte')).default
}));

import Page from './+page.svelte';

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
		'/api/activities/a1/streams': () => ({
			sample_count: 3,
			channels: { lat: [52, 52.01, 52.02], lng: [21, 21.02, 21.01] }
		}),
		'/api/plan/weeks': (url) => ({ week_start: url.match(/weeks\/([\d-]+)/)![1], days: [] }),
		'/api/wellness/recovery': () => ({
			hrv_7d: 52.2,
			hrv_mean_60d: 52,
			hrv_sd_60d: 6,
			rhr_7d: 51.6,
			rhr_mean_60d: 49.4,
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
	expect(ms / 86400000).toBe(91);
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
const weekCard = () => document.querySelector('.week')!;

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
	await vi.waitFor(() => expect(weekCard().textContent).toContain('Last week'));
	expect(urls('/api/load/weeks')).toEqual(['/api/load/weeks?until=2026-12-20&count=1']);
	expect(text()).toContain('Total 1 h 0 min 10.0 km 80');
	expect(text()).toContain('All run 1 h 0 min 10.0 km 80');
	expect(document.querySelector('.cols, .legend')).toBeNull();
});

test('previous arrow loads the week before', async () => {
	// spec: dashboard / Week picker / Previous week by arrow
	clock();
	routes['/api/load/weeks'] = (url) => [week(url.includes('12-20') ? '2026-12-14' : '2026-12-07')];
	render();
	await vi.waitFor(() => expect(weekCard().textContent).toContain('Last week'));
	document.querySelector<HTMLElement>('[aria-label="Previous week"]')!.click();
	await vi.waitFor(() => expect(weekCard().textContent).toContain('7–13 Dec'));
	expect(urls('/api/load/weeks')[1]).toBe('/api/load/weeks?until=2026-12-13&count=1');
});

test('stale week response is dropped and a failure keeps the card', async () => {
	// spec: dashboard / Week picker (edge: out-of-order and failed responses)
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
	await vi.waitFor(() => expect(text()).toContain('Last week'));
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

test('widgets keep phone order Recovery, Last activity, week card, calendar', async () => {
	// manual: dashboard / Dashboard widget layout (DOM order only, columns checked in 5.2)
	render();
	await vi.waitFor(() => expect(text()).toContain('Balanced'));
	const left = document.querySelector('.widgets .left')!;
	expect(left.children[0].textContent).toContain('HRV');
	expect(left.children[1].getAttribute('href')).toBe('/activities/a1');
	expect(left.children[2].classList).toContain('week');
	expect(document.querySelector('.widgets')!.children[0].classList).toContain('left');
	expect(document.querySelector('.widgets')!.children[1].classList).toContain('right');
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
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('91')));
	clickRange('1 year'); // slow
	clickRange('6 weeks'); // fast, newer
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('42')));
	release();
	await flush();
	expect(sizes()).toEqual(Array(1).fill('42'));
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
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('91')));
	fail = true;
	clickRange('1 year');
	await vi.waitFor(() => expect(text()).toContain('Could not load this range.'));
	expect(text()).not.toContain('Could not load the dashboard.');
	expect(document.querySelectorAll('[aria-label=Range] button')).toHaveLength(3);
	expect(sizes()).toEqual(Array(1).fill('91'));
	fail = false;
	clickRange('6 weeks');
	await vi.waitFor(() => expect(text()).not.toContain('Could not load this range.'));
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('42')));
});

test('stale range failure is ignored', async () => {
	// spec: dashboard / Fitness chart / Change range (edge: older request rejects late)
	const base = routes['/api/load/daily'];
	let fail!: () => void;
	const slow = new Promise<void>((_, rej) => (fail = () => rej(new Error('boom'))));
	let calls = 0;
	routes['/api/load/daily'] = (url) => (++calls === 2 ? slow : base(url));
	render();
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('91')));
	clickRange('1 year'); // slow, will fail
	clickRange('6 weeks');
	await vi.waitFor(() => expect(sizes()).toEqual(Array(1).fill('42')));
	fail();
	await flush();
	expect(text()).not.toContain('Could not load this range.');
	expect(sizes()).toEqual(Array(1).fill('42'));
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
	// spec: dashboard / Page-wide range toggle / Toggle in the header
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
	// spec: dashboard / Week picker (edge: first load failed, picker stays usable)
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
	await vi.waitFor(() => expect(document.querySelector('.left a')).not.toBeNull());
	const a = document.querySelector<HTMLElement>('.left a')!;
	expect(a.textContent.replaceAll('\u00a0', ' ')).toMatch(
		/Morning Run Sun, 20 Dec 2026 52 min.*10\.2 km.*64/
	);
	expect(a.textContent).not.toMatch(/\d:\d\d/); // no time of day
	expect(a.querySelector<HTMLElement>('i')!.style.background).toBe('var(--sport-run)');
});

test('spec: dashboard / Sport icons / Gravel icon on Last activity', async () => {
	const base = routes['/api/activities']('') as { items: object[] };
	routes['/api/activities'] = () => ({ items: [{ ...base.items[0], sport_key: 'gravel_ride' }] });
	render();
	await vi.waitFor(() => expect(document.querySelector('.left a')).not.toBeNull());
	const icon = document.querySelector<HTMLElement>('.left a [data-sport-icon]')!;
	expect(icon.dataset.sportIcon).toBe('gravel_ride');
	expect(icon.parentElement!.style.color).toBe('var(--sport-ride)');
	expect(document.querySelector<HTMLElement>('.left a i')!.style.background).toBe(
		'var(--sport-ride)'
	);
});

test('card opens the activity', async () => {
	// spec: dashboard / Last activity card / Card opens the activity
	render();
	await vi.waitFor(() => expect(document.querySelector('.left a')).not.toBeNull());
	expect(document.querySelector('.left a')!.getAttribute('href')).toBe('/activities/a1');
});

test('activity without distance', async () => {
	// spec: dashboard / Last activity card / Activity without distance
	const base = routes['/api/activities']('') as { items: object[] };
	routes['/api/activities'] = () => ({ items: [{ ...base.items[0], distance_m: null }] });
	render();
	await vi.waitFor(() => expect(document.querySelector('.left a')).not.toBeNull());
	const t = (document.querySelector('.left a')!.textContent ?? '').replaceAll('\u00a0', ' ');
	expect(t).toContain('52 min');
	expect(t).not.toMatch(/km/);
});

test('spec: dashboard / Last activity card / Track thumbnail', async () => {
	render();
	await vi.waitFor(() =>
		expect(document.querySelector('.left a svg[aria-label=Track] path')).not.toBeNull()
	);
	const path = document.querySelector('.left a svg[aria-label=Track] path')!;
	expect(path.getAttribute('d')).toMatch(/^M[\d. ]+L/);
	expect(path.getAttribute('stroke')).toBe('var(--sport-run)');
	expect(urls('/api/activities/a1/streams')).toHaveLength(1);
});

test('spec: dashboard / Last activity card / No track', async () => {
	const base = routes['/api/activities']('') as { items: object[] };
	routes['/api/activities'] = () => ({ items: [{ ...base.items[0], sport_key: 'indoor' }] });
	render();
	await vi.waitFor(() => expect(document.querySelector('.left a')).not.toBeNull());
	await flush();
	expect(document.querySelector('.left a svg[aria-label=Track]')).toBeNull();
	expect(urls('/api/activities/a1/streams')).toHaveLength(0);
});

test('a failed streams request leaves the card without a thumbnail', async () => {
	routes['/api/activities/a1/streams'] = () => {
		throw new Error('boom');
	};
	render();
	await vi.waitFor(() => expect(document.querySelector('.left a')).not.toBeNull());
	await flush();
	expect(document.querySelector('.left a svg[aria-label=Track]')).toBeNull();
	expect(document.querySelector('.widgets')).not.toBeNull();
});

test('spec: dashboard / Recovery card / Recovery shown', async () => {
	render();
	await vi.waitFor(() => expect(text()).toContain('Balanced'));
	expect(text()).toContain('HRV 52 ms Balanced');
	expect(text()).toContain('Resting HR 52 bpm +2 vs normal');
	expect(text()).toContain('Sleep 6 h 35 min 77');
});

test('spec: dashboard / Recovery card / Recovery without data', async () => {
	routes['/api/wellness/recovery'] = () => ({
		hrv_7d: null,
		hrv_mean_60d: null,
		hrv_sd_60d: null,
		rhr_7d: null,
		rhr_mean_60d: null,
		sleep: null
	});
	render();
	await vi.waitFor(() => expect(text()).toContain('HRV –'));
	expect(text()).toContain('Sleep –');
});

test('recovery colors and a zero resting heart rate difference', async () => {
	// spec: dashboard / Resting heart rate change color, HRV status
	routes['/api/wellness/recovery'] = () => ({
		hrv_7d: 41,
		hrv_mean_60d: 52,
		hrv_sd_60d: 6,
		rhr_7d: 49.6,
		rhr_mean_60d: 49.4,
		sleep: { date: '2026-12-20', seconds: 23700, score: null }
	});
	render();
	await vi.waitFor(() => expect(text()).toContain('Low'));
	expect(text()).toContain('Resting HR 50 bpm 0 vs normal');
	expect(text()).toContain('Sleep 6 h 35 min');
	const low = [...document.querySelectorAll<HTMLElement>('.left small')].find(
		(e) => e.textContent === 'Low'
	)!;
	expect(low.style.color).toBe('var(--warning)');
});
