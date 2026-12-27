import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

import Page from './+page.svelte';

const week = (week_start: string, sessions = 1) => ({
	week_start,
	moving_time_s: sessions * 3600,
	sessions,
	distance_m: null,
	ascent_m: null,
	load: 0,
	feel: null,
	rpe: null,
	groups: [],
	plan: null
});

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
	// Wednesday 23 Dec 2026
	vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 12) });
	pending = false;
	routes = {
		'/api/stats/weeks': () => [week('2026-12-21')],
		'/api/load/daily': () => []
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
const render = () => {
	m = mount(Page, { target: document.body });
	flushSync();
};
const urls = (p: string) => fetchMock.mock.calls.map((c) => c[0]).filter((u) => u.startsWith(p));

test('default range', async () => {
	// spec: stats / Stats screen range / Default range
	render();
	await vi.waitFor(() => expect(urls('/api/stats/weeks')).toHaveLength(1));
	const q = 'from=2026-11-24&to=2026-12-23';
	expect(urls('/api/stats/weeks')).toEqual([`/api/stats/weeks?${q}&today=2026-12-23`]);
});

test('pick one year reloads every section', async () => {
	// spec: stats / Stats screen range / Pick one year
	render();
	await vi.waitFor(() => expect(urls('/api/stats/weeks')).toHaveLength(1));
	[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')]
		.find((b) => b.textContent === '1 year')!
		.click();
	await vi.waitFor(() => expect(urls('/api/stats/weeks')).toHaveLength(2));
	expect(urls('/api/stats/weeks')[1]).toContain('from=2025-12-24&to=2026-12-23');
});

test('pick 90 days reloads every section', async () => {
	// spec: stats / Stats screen range / Pick 90 days
	render();
	await vi.waitFor(() => expect(urls('/api/stats/weeks')).toHaveLength(1));
	[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')]
		.find((b) => b.textContent === '90 days')!
		.click();
	await vi.waitFor(() => expect(urls('/api/stats/weeks')).toHaveLength(2));
	expect(urls('/api/stats/weeks')[1]).toContain('from=2026-09-25&to=2026-12-23');
});

test('custom range deselects the presets', async () => {
	// spec: stats / Stats screen range / Custom range
	render();
	await vi.waitFor(() => expect(urls('/api/stats/weeks')).toHaveLength(1));
	document.querySelector<HTMLElement>('.trigger')!.click();
	await vi.waitFor(() => expect(document.querySelector('.pop')).not.toBeNull());
	const day = (iso: string) => document.querySelector<HTMLElement>(`.pop [data-date="${iso}"]`)!;
	for (let i = 0; i < 5; i++)
		document.querySelector<HTMLElement>('[aria-label="Previous month"]')!.click();
	await vi.waitFor(() => expect(day('2026-06-01')).not.toBeNull());
	day('2026-06-01').click();
	for (let i = 0; i < 2; i++)
		document.querySelector<HTMLElement>('[aria-label="Next month"]')!.click();
	await vi.waitFor(() => expect(day('2026-08-31')).not.toBeNull());
	day('2026-08-31').click();
	await vi.waitFor(() =>
		expect(urls('/api/stats/weeks').at(-1)).toContain('from=2026-06-01&to=2026-08-31')
	);
	expect(document.querySelectorAll('[aria-label="Range"] button.on')).toHaveLength(0);
});

test('loading shows placeholders in the section shapes', () => {
	// spec: stats / Stats loading and empty states / Loading
	pending = true;
	render();
	expect(document.querySelectorAll('.skeleton').length).toBeGreaterThan(3);
	expect(document.querySelector('.heatmap .skeleton')).not.toBeNull();
	expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
});

test('empty range says so and keeps the range control', async () => {
	// spec: stats / Stats loading and empty states / Empty range
	routes['/api/stats/weeks'] = () => [week('2026-12-21', 0)];
	render();
	await vi.waitFor(() => expect(document.body.textContent).toContain('No training in this range'));
	expect(document.querySelector('.trigger')).not.toBeNull();
	expect(document.querySelector('.skeleton')).toBeNull();
});

test('a range change keeps the content and the bars, then updates them in place', async () => {
	// spec: stats / Smooth range change of the Stats sections / No flash on range change
	// spec: stats / Smooth range change of the Stats sections / Charts animate
	render();
	await vi.waitFor(() => expect(document.querySelector('.col')).not.toBeNull());
	const col = document.querySelector('.col')!;
	let release!: () => void;
	const gate = new Promise<void>((r) => (release = r));
	const weeksRoute = routes['/api/stats/weeks'];
	routes['/api/stats/weeks'] = (u) =>
		u.includes('2025-12-24')
			? gate.then(() => [week('2026-12-21'), week('2026-12-14')])
			: weeksRoute(u);
	[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')]
		.find((b) => b.textContent === '1 year')!
		.click();
	await vi.waitFor(() => expect(urls('/api/stats/weeks')).toHaveLength(2));
	flushSync();
	expect(document.querySelector('.skeleton')).toBeNull();
	expect(document.querySelector('.sections')!.getAttribute('aria-busy')).toBe('true');
	release();
	await vi.waitFor(() => expect(document.querySelectorAll('.col')).toHaveLength(2));
	expect(document.querySelectorAll('.col')[1]).toBe(col); // keyed bar kept
	await vi.waitFor(() =>
		expect(document.querySelector('.sections')!.getAttribute('aria-busy')).toBe('false')
	);
});
