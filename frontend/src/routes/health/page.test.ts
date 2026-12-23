import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

vi.mock('#lib/WellnessChart.svelte', async () => ({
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
const tile = (label: string) =>
	[...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((t) =>
		t.textContent.startsWith(label)
	)!;
const chart = () => document.querySelector<HTMLElement>('[data-testid="chart"]')!;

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

test('loading shows placeholders for tiles and chart', async () => {
	// spec: health / Health loading and empty states / Loading
	pending = true;
	await render();
	expect(document.querySelectorAll('[role="radio"] .skeleton')).toHaveLength(5);
	expect(document.querySelector('[aria-busy="true"] .skeleton')).not.toBeNull();
	expect(chart()).toBeNull();
});

test('empty range says so', async () => {
	// spec: health / Health loading and empty states / Empty range
	routes['/api/wellness/series'] = () => [];
	await render();
	expect(text()).toContain('No health data in this range');
});

test('tiles show the recovery numbers and the latest steps', async () => {
	// spec: health / Metric tiles / Tiles shown
	await render();
	expect(tile('HRV').textContent.replaceAll(' ', ' ')).toContain('52 ms');
	expect(tile('HRV').textContent).toContain('Balanced');
	expect(tile('Resting HR').textContent.replaceAll(' ', ' ')).toContain('52 bpm');
	expect(tile('Resting HR').textContent).toContain('+2 vs normal');
	expect(tile('Sleep').textContent.replaceAll(' ', ' ')).toContain('6 h 35 min');
	expect(tile('Sleep').querySelector<HTMLElement>('small')!.textContent).toBe('Sleep');
	expect(tile('Sleep').innerHTML).toContain('var(--warning)');
	expect(tile('Steps').textContent.replaceAll(' ', ' ')).toContain('9 812 avg 8 406');
});

test.each([
	[1, 'Great'],
	[2, 'Good'],
	[3, 'Average'],
	[4, 'Poor']
])('sleep quality %i reads %s', async (q, label) => {
	// spec: health / Metric tiles / Sleep quality labels
	routes['/api/wellness/series'] = () => [day('2026-12-23', { sleep_quality: q })];
	await render();
	expect(tile('Sleep').textContent).toContain(label);
});

test('metric without data shows a dash', async () => {
	// spec: health / Metric tiles / Metric without data
	await render();
	expect(tile('Floors').textContent).toBe('Floors –');
});

test('select sleep marks the tile and charts hours with the average', async () => {
	// spec: health / Metric chart / Select sleep
	routes['/api/wellness/series'] = () => [day('2026-12-22', { sleep_s: 28800 }), day('2026-12-23')];
	await render();
	expect(tile('HRV').getAttribute('aria-checked')).toBe('true');
	tile('Sleep').click();
	flushSync();
	expect(tile('Sleep').getAttribute('aria-checked')).toBe('true');
	expect(chart().dataset.label).toBe('Sleep');
	expect(chart().dataset.values).toBe('[8,null]');
	expect(chart().dataset.average).toBe('[8,8]');
});

test('HRV chart carries the normal band and gaps', async () => {
	// spec: health / Metric chart / HRV band
	await render();
	expect(chart().dataset.band).toBe('{"low":46,"high":58}');
	// spec: health / Metric chart / Missing days
	expect(chart().dataset.values).toBe('[50,55,null]');
});

test('arrow keys move the selection', async () => {
	// spec: health / Metric chart / Select sleep
	await render();
	const group = document.querySelector('[role="radiogroup"]')!;
	group.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
	await vi.waitFor(() => expect(document.activeElement).toBe(tile('Resting HR')));
	expect(tile('Resting HR').getAttribute('aria-checked')).toBe('true');
	group.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
	await vi.waitFor(() => expect(document.activeElement).toBe(tile('HRV')));
	expect(tile('HRV').getAttribute('aria-checked')).toBe('true');
});

test('hovering a day shows its date', () => {
	// spec: health / Metric chart / Hover a day
	const s = dateSeries();
	const v = s.value as (u: unknown, v: number) => string;
	expect(v(null, Date.parse('2026-12-20T12:00:00Z') / 1000)).toBe('Sun 20 Dec 2026');
});
