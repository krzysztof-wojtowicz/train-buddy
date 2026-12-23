import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

vi.mock('#lib/WellnessChart.svelte', async () => ({
	default: (await import('../ChartStub.test.svelte')).default
}));
vi.mock('#lib/SleepChart.svelte', async () => ({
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
	routes = { '/api/wellness/series': () => SERIES, '/api/wellness/recovery': () => RECOVERY };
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
		'/api/wellness/series?from=2026-11-24&to=2026-12-23'
	]);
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
	expect(document.querySelectorAll('[data-metric] > .skeleton')).toHaveLength(5);
	expect(document.querySelector('[data-testid="chart"]')).toBeNull();
});

test('empty range says so in every card', async () => {
	// spec: health / Health loading and empty states / Empty range
	routes['/api/wellness/series'] = () => [];
	await render();
	expect(text().match(/No health data in this range/g)).toHaveLength(5);
});

test('five cards in order with their headlines', async () => {
	// spec: health / Metric cards / Headlines shown
	await render();
	expect(
		[...document.querySelectorAll('[data-metric]')].map((c) => (c as HTMLElement).dataset.metric)
	).toEqual(['hrv', 'resting_hr', 'sleep', 'steps', 'floors']);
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
	expect(document.querySelectorAll('.cards > [data-metric]')).toHaveLength(5);
	// spec: health / Health layout / Desktop layout
	expect(card('sleep').classList.contains('wide')).toBe(true);
	expect(document.querySelectorAll('.wide')).toHaveLength(1);
});

test('hovering a day shows its date', () => {
	// spec: health / Heart chart cards / Hover a day
	const s = dateSeries();
	const v = s.value as (u: unknown, v: number) => string;
	expect(v(null, Date.parse('2026-12-20T12:00:00Z') / 1000)).toBe('Sun 20 Dec 2026');
});
