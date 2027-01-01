import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

vi.mock('#lib/WellnessChart.svelte', async () => ({
	default: (await import('../ChartStub.test.svelte')).default
}));
vi.mock('#lib/SleepChart.svelte', async () => ({
	default: (await import('../ChartStub.test.svelte')).default
}));
vi.mock('#lib/CheckInChart.svelte', async () => ({
	default: (await import('../ChartStub.test.svelte')).default
}));

import Page from './+page.svelte';
import { dateSeries } from '#lib/chart-style.js';

const day = (date: string, o: object = {}) => ({
	date,
	hrv: null,
	resting_hr: null,
	sleep_s: null,
	sleep_score: null,
	sleep_quality: null,
	steps: null,
	floors: null,
	...o
});
const RECOVERY = {
	hrv_7d: 52,
	hrv_mean_60d: 52,
	hrv_sd_60d: 6,
	hrv_range: { low: 46, high: 58, source: 'baseline' },
	rhr_7d: 51.6,
	rhr_mean_60d: 49.4,
	rhr_sd_60d: 2,
	sleep: { date: '2026-12-23', seconds: 23700, score: 77 }
};
const SERIES = [
	day('2026-12-21', { steps: 7000, hrv: 50 }),
	day('2026-12-22', { steps: 9812, hrv: 55 }),
	day('2026-12-23', { sleep_quality: 2 })
];

const checkIn = (date: string, note = '') => ({
	date,
	energy: 4,
	soreness: 2,
	stress: 3,
	mood: 4,
	note,
	updated_at: null
});
const NOTHING = { vo2max_run: null, vo2max_ride: null, races: [] };
let routes: Record<string, (url: string) => unknown> = {};
let pending = false;
const fetchMock = vi.fn((url: string) => {
	const key = Object.keys(routes).find((k) => url.startsWith(k));
	if (!key) throw new Error(`unexpected ${url}`);
	if (pending) return new Promise(() => {});
	return Promise.resolve({ ok: true, json: () => Promise.resolve(routes[key](url)) });
});
let m: object;
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 12) });
	pending = false;
	routes = {
		'/api/wellness/series': () => SERIES,
		'/api/check-ins': () => [checkIn('2026-12-21')],
		'/api/wellness/recovery': () => RECOVERY,
		'/api/performance/vo2max': () => ({ run: [], ride: [] }), // before its shorter prefix
		'/api/performance': () => NOTHING
	};
	fetchMock.mockClear();
	vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
	vi.useRealTimers();
	vi.unstubAllGlobals();
});
const render = async () => {
	m = mount(Page, { target: document.body });
	flushSync();
	if (!pending) await vi.waitFor(() => expect(document.querySelector('.skeleton')).toBeNull());
};
const urls = (p: string) => fetchMock.mock.calls.map((c) => c[0]).filter((u) => u.startsWith(p));
const text = () => (document.body.textContent ?? '').replaceAll(' ', ' ');
const card = (key: string) => document.querySelector<HTMLElement>(`[data-metric="${key}"]`)!;
const head = (key: string) =>
	card(key).querySelector<HTMLElement>('.headline')!.textContent.replaceAll('\u00a0', ' ');
const chart = (key: string) => card(key).querySelector<HTMLElement>('[data-testid="chart"]')!;

test('default range', async () => {
	// spec: health / Health screen range / Default range
	await render();
	expect(urls('/api/wellness/series')).toEqual([
		'/api/wellness/series?from=2026-12-17&to=2026-12-23'
	]);
});

test('the 7 days preset is marked by default and can be picked again', async () => {
	// spec: health / Health screen range / Default range
	await render();
	const button = (label: string) =>
		[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')].find(
			(b) => b.textContent === label
		)!;
	const picked = () => document.querySelector('[aria-label="Range"] button.on')?.textContent;
	expect(picked()).toBe('7 days');
	button('90 days').click();
	await vi.waitFor(() => expect(urls('/api/wellness/series')).toHaveLength(2));
	button('7 days').click();
	await vi.waitFor(() => expect(urls('/api/wellness/series')).toHaveLength(3));
	expect(urls('/api/wellness/series')[2]).toContain('from=2026-12-17&to=2026-12-23');
	expect(picked()).toBe('7 days');
});

test('pick 90 days reloads the chart', async () => {
	// spec: health / Health screen range / Pick 90 days
	await render();
	[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')]
		.find((b) => b.textContent === '90 days')!
		.click();
	await vi.waitFor(() => expect(urls('/api/wellness/series')).toHaveLength(2));
	expect(urls('/api/wellness/series')[1]).toBe(
		'/api/wellness/series?from=2026-09-25&to=2026-12-23'
	);
});

test('loading shows placeholders for headlines and charts', async () => {
	// spec: health / Health loading and empty states / Loading
	pending = true;
	await render();
	expect(document.querySelectorAll('.headline .skeleton')).toHaveLength(5);
	expect(document.querySelectorAll('[data-metric] > .skeleton')).toHaveLength(6);
	expect(document.querySelector('[data-testid="chart"]')).toBeNull();
});

test('empty range says so in every card', async () => {
	// spec: health / Health loading and empty states / Empty range
	routes['/api/wellness/series'] = () => [];
	await render();
	expect(text().match(/No health data in this range/g)).toHaveLength(5);
});

test('six cards in order with their headlines', async () => {
	// spec: health / Metric cards / Headlines shown
	await render();
	expect(
		[...document.querySelectorAll('[data-metric]')].map((c) => (c as HTMLElement).dataset.metric)
	).toEqual(['hrv', 'resting_hr', 'sleep', 'check_in', 'steps', 'floors']);
	expect(head('hrv')).toContain('52 ms');
	expect(head('hrv')).toContain('Balanced');
	expect(head('resting_hr')).toContain('52 bpm');
	expect(head('resting_hr')).toContain('+2 vs normal');
	expect(head('sleep')).toContain('6 h 35 min');
	expect(card('sleep').innerHTML).toContain('var(--warning)');
	expect(head('steps')).toContain('9 812 avg 8 406');
});

test.each([
	[1, 'Great'],
	[2, 'Good'],
	[3, 'Average'],
	[4, 'Poor']
])('sleep quality %i reads %s', async (q, label) => {
	// spec: health / Metric cards / Sleep quality labels
	routes['/api/wellness/series'] = () => [day('2026-12-23', { sleep_quality: q })];
	await render();
	expect(head('sleep')).toContain(label);
});

test('metric without data shows a dash', async () => {
	// spec: health / Metric cards / Metric without data
	await render();
	expect(head('floors')).toBe('–');
});

test('heart charts carry the band, the heart color and gaps', async () => {
	// spec: health / Heart chart cards / HRV band
	await render();
	expect(chart('hrv').dataset.band).toBe('{"low":46,"high":58}');
	expect(chart('hrv').dataset.color).toBe('--metric-hr');
	// spec: health / Heart chart cards / Resting HR band
	expect(chart('resting_hr').dataset.band).toBe('{"low":47.4,"high":51.4}');
	expect(chart('resting_hr').dataset.color).toBe('--metric-hr');
	// spec: health / Heart chart cards / Missing days
	expect(chart('hrv').dataset.values).toBe('[50,55,null]');
});

test('steps and floors are bars with a 7-day average', async () => {
	// spec: health / Steps and floors chart cards / Steps bars
	await render();
	expect(chart('steps').dataset).toMatchObject({ kind: 'bars', color: '--chart-2' });
	expect(chart('steps').dataset.average).toBe('[7000,8406,8406]');
	// spec: health / Steps and floors chart cards / Floors bars
	expect(chart('floors').dataset).toMatchObject({ kind: 'bars', color: '--chart-3' });
});

test('sleep chart gets hours and scores', async () => {
	// spec: health / Sleep chart card / Two bars per day
	routes['/api/wellness/series'] = () => [day('2026-12-22', { sleep_s: 28800, sleep_score: 85 })];
	await render();
	expect(chart('sleep').dataset.values).toBe('[8]');
	expect(chart('sleep').dataset.scores).toBe('[85]');
});

test('a range change keeps the cards without placeholders until the data arrives', async () => {
	// spec: health / Smooth range change on Health / No flash on range change
	await render();
	const first = chart('hrv');
	pending = true; // the next request never resolves
	[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')]
		.find((b) => b.textContent === '1 year')!
		.click();
	flushSync();
	expect(document.querySelector('.skeleton')).toBeNull();
	expect(chart('hrv')).toBe(first);
	expect(card('hrv').closest('[aria-busy]')!.getAttribute('aria-busy')).toBe('true');
});

test('layout: one column, sleep spans the full width on desktop', async () => {
	// spec: health / Health layout / Phone layout
	await render();
	expect(document.querySelectorAll('.cards > [data-metric]')).toHaveLength(6);
	// spec: health / Health layout / Desktop layout
	expect(card('sleep').classList.contains('wide')).toBe(true);
	expect(card('check_in').classList.contains('wide')).toBe(true);
	expect(document.querySelectorAll('.wide')).toHaveLength(2);
});

test('hovering a day shows its date', () => {
	// spec: health / Heart chart cards / Hover a day
	const s = dateSeries();
	const v = s.value as (u: unknown, v: number) => string;
	expect(v(null, Date.parse('2026-12-20T12:00:00Z') / 1000)).toBe('Sun 20 Dec 2026');
});

const performanceCard = () => document.querySelector<HTMLElement>('.performance');

test('VO2 max and races', async () => {
	// spec: health / Performance card / VO2 max and races
	routes['/api/performance'] = () => ({
		vo2max_run: { value: 51, date: '2026-12-21', source: 'Garmin' },
		vo2max_ride: null,
		races: [
			{ distance_m: 5000, seconds: 1125 },
			{ distance_m: 10000, seconds: 2345 },
			{ distance_m: 21097.5, seconds: 5170 },
			{ distance_m: 42195, seconds: 10790 }
		]
	});
	await render();
	await vi.waitFor(() => expect(performanceCard()).not.toBeNull());
	const t = performanceCard()!.textContent.replaceAll('\u00a0', ' ').replace(/\s+/g, ' ');
	expect(t).toContain('Running VO2 max 51 21 Dec, Garmin');
	expect(t).not.toContain('Cycling');
	expect(t).toContain('Estimate');
	for (const x of ['5 km 18:45', '10 km 39:05', 'Half marathon 1:26:10', 'Marathon 2:59:50'])
		expect(t).toContain(x);
	const cards = [...document.querySelectorAll('.card')];
	expect(cards.at(-1)).toBe(performanceCard()); // below the metric cards
	expect(urls('/api/performance?')).toEqual(['/api/performance?today=2026-12-23']);
});

test('nothing known', async () => {
	// spec: health / Performance card / Nothing known
	await render();
	await vi.waitFor(() => expect(urls('/api/performance?')).toHaveLength(1));
	await new Promise((r) => queueMicrotask(() => r(null)));
	flushSync();
	expect(performanceCard()).toBeNull();
	expect(text()).not.toContain('Performance');
});

test('a single VO2 max without races shows no estimate', async () => {
	// spec: health / Performance card / Nothing known (missing values are left out)
	routes['/api/performance'] = () => ({
		...NOTHING,
		vo2max_ride: { value: 53, date: '2026-12-20', source: 'Garmin' }
	});
	await render();
	await vi.waitFor(() => expect(performanceCard()).not.toBeNull());
	const t = performanceCard()!.textContent;
	expect(t).toContain('Cycling');
	expect(t).not.toContain('Running');
	expect(t).not.toContain('Estimate');
});

const vo2 = (over: object = {}) => ({
	value: 57.4,
	date: '2026-12-21',
	source: 'Garmin',
	previous: { value: 56.8, date: '2026-12-07' },
	rating: 'Superior',
	limits: [40.5, 44, 48.3, 54],
	...over
});
const performance = async (data: object) => {
	routes['/api/performance'] = () => ({ ...NOTHING, ...data });
	await render();
	await vi.waitFor(() => expect(performanceCard()).not.toBeNull());
	return performanceCard()!.textContent.replaceAll('\u00a0', ' ').replace(/\s+/g, ' ');
};
const trends = () => [...performanceCard()!.querySelectorAll<HTMLElement>('.trend')];
const trendText = () => trends()[0].textContent.replaceAll('\u00a0', ' ');

test('VO2 max rising: up arrow and the gain', async () => {
	// spec: health / Performance trends / VO2 max rising
	const t = await performance({ vo2max_run: vo2() });
	expect(trendText()).toBe('↑ +0.6');
	expect(trends()[0].style.color).toBe('var(--success)');
	expect(t).toContain('57.4 Superior');
	expect(t).not.toContain('14 days ago');
	expect(performanceCard()!.querySelector('[role=meter]')).not.toBeNull();
	expect(performanceCard()!.querySelector('a')).toBeNull();
});

test('Slower estimate: down arrow in the warning color', async () => {
	// spec: health / Performance trends / Slower estimate
	await performance({
		races: [{ distance_m: 10000, seconds: 2410, previous_seconds: 2390 }]
	});
	expect(trendText()).toBe('↓ 20 s slower');
	expect(trends()[0].style.color).toBe('var(--warning)');
});

test('Unchanged: a flat mark', async () => {
	// spec: health / Performance trends / Unchanged
	await performance({ vo2max_run: vo2({ previous: { value: 57.4, date: '2026-12-07' } }) });
	expect(trendText()).toBe('→ No change');
});

test('without an earlier value no trend is shown', async () => {
	// spec: health / Performance trends
	await performance({
		vo2max_run: vo2({ previous: null }),
		races: [{ distance_m: 10000, seconds: 2410, previous_seconds: null }]
	});
	expect(trends()).toEqual([]);
});

test('without an athlete profile: the value without arcs and a link to Settings', async () => {
	// spec: health / VO2 max gauge / No athlete profile
	const t = await performance({ vo2max_run: vo2({ value: 52, rating: null, limits: null }) });
	expect(t).toContain('Running VO2 max 52');
	expect(performanceCard()!.querySelector('svg')).toBeNull();
	expect(performanceCard()!.querySelector('a')!.getAttribute('href')).toContain('settings#athlete');
});

const race = (seconds: number, previous_seconds: number) => ({
	races: [{ distance_m: 10000, seconds, previous_seconds }]
});
const previously = (value: number) => ({
	vo2max_run: vo2({ previous: { value, date: '2026-12-07' } })
});

test.each([
	['a lower VO2 max', previously(58), '↓ -0.6', 'var(--warning)'],
	['a difference below one decimal', previously(57.42), '→ No change', 'var(--muted)'],
	['just under a minute faster', race(2400, 2459), '↑ 59 s faster', 'var(--success)'],
	['a minute faster', race(2400, 2460), '↑ 1:00 faster', 'var(--success)'],
	['the same time', race(2400, 2400), '→ No change', 'var(--muted)']
])('trend of %s', async (_, data, words, color) => {
	// spec: health / Performance trends
	await performance(data);
	expect(trendText()).toBe(words);
	expect(trends()[0].style.color).toBe(color);
});

const notes = () => [...card('check_in').querySelectorAll('li')].map((li) => li.textContent);

test('the check-in card asks for the range and follows it', async () => {
	// spec: health / Check-in card / Four lines
	await render();
	expect(urls('/api/check-ins')).toEqual(['/api/check-ins?from=2026-12-17&to=2026-12-23']);
	expect(chart('check_in').dataset.n).toBe('7');
	[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')]
		.find((b) => b.textContent === '90 days')!
		.click();
	await vi.waitFor(() => expect(chart('check_in').dataset.n).toBe('90'));
});

test('a range without check-ins says so', async () => {
	// spec: health / Check-in card / No check-ins
	routes['/api/check-ins'] = () => [];
	await render();
	expect(card('check_in').textContent).toContain('No check-ins in this range');
	expect(card('check_in').querySelector('[data-testid="chart"], ul')).toBeNull();
});

test('a failed check-in load fails like the metric cards', async () => {
	// spec: health / Check-in card
	delete routes['/api/check-ins'];
	m = mount(Page, { target: document.body });
	await vi.waitFor(() => expect(text()).toContain('Could not load the health data.'));
});

test('notes are listed with their dates, newest first', async () => {
	// spec: health / Check-in notes / Notes listed
	routes['/api/check-ins'] = () => [
		checkIn('2026-12-19', 'Heavy legs'),
		checkIn('2026-12-20'),
		checkIn('2026-12-22', 'Slept well')
	];
	await render();
	expect(notes()).toEqual([
		expect.stringMatching(/22 Dec.*Slept well/),
		expect.stringMatching(/19 Dec.*Heavy legs/)
	]);
	expect(card('check_in').querySelector('button')).toBeNull();
});

test('without a note there is no list', async () => {
	// spec: health / Check-in notes
	await render();
	expect(card('check_in').querySelector('ul')).toBeNull();
});

test('five notes need no "Show all"', async () => {
	// spec: health / Check-in notes / Many notes (boundary)
	routes['/api/check-ins'] = () =>
		[1, 2, 3, 4, 5].map((i) => checkIn(`2026-12-0${i}`, 'Zmęczone nogi 🦵'));
	await render();
	expect(notes()).toHaveLength(5);
	expect(card('check_in').querySelector('button')).toBeNull();
});

test('many notes: five until "Show all"', async () => {
	// spec: health / Check-in notes / Many notes
	routes['/api/check-ins'] = () =>
		Array.from({ length: 12 }, (_, i) =>
			checkIn(`2026-12-${String(i + 1).padStart(2, '0')}`, `note ${i + 1}`)
		);
	await render();
	expect(notes()).toHaveLength(5);
	expect(notes()[0]).toContain('note 12');
	card('check_in').querySelector<HTMLButtonElement>('button')!.click();
	flushSync();
	expect(notes()).toHaveLength(12);
	expect(card('check_in').querySelector('button')).toBeNull();
	// another range starts folded again
	[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')]
		.find((b) => b.textContent === '90 days')!
		.click();
	await vi.waitFor(() => expect(notes()).toHaveLength(5));
});

// manual: health / Health cards without empty strips / Legend on a phone (measured in a browser, group 7)
// manual: health / Performance card / One row on a desktop (measured in a browser, group 8)
