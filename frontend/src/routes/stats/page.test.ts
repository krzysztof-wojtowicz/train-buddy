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

const daysOf = (url: string) => {
	const q = new URL(url, 'http://x').searchParams;
	const out = [];
	for (let d = Date.parse(q.get('from')!); d <= Date.parse(q.get('to')!); d += 864e5)
		out.push({ date: new Date(d).toISOString().slice(0, 10), groups: [] });
	return out;
};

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
		'/api/stats/days': daysOf,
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
	const q = 'from=2026-12-17&to=2026-12-23';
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

test('the 7 days preset is marked by default and can be picked again', async () => {
	// spec: stats / Stats screen range / Default range
	render();
	await vi.waitFor(() => expect(urls('/api/stats/weeks')).toHaveLength(1));
	const button = (label: string) =>
		[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')].find(
			(b) => b.textContent === label
		)!;
	const picked = () => document.querySelector('[aria-label="Range"] button.on')?.textContent;
	expect(picked()).toBe('7 days');
	button('90 days').click();
	await vi.waitFor(() => expect(urls('/api/stats/weeks')).toHaveLength(2));
	button('7 days').click();
	await vi.waitFor(() => expect(urls('/api/stats/weeks')).toHaveLength(3));
	expect(urls('/api/stats/weeks')[2]).toContain('from=2026-12-17&to=2026-12-23');
	expect(picked()).toBe('7 days');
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
	for (let i = 0; i < 6; i++)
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
	[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')]
		.find((b) => b.textContent === '90 days')!
		.click();
	await vi.waitFor(() => expect(document.querySelectorAll('.col')).toHaveLength(1));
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
	await vi.waitFor(() => expect(urls('/api/stats/weeks')).toHaveLength(3));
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

const title = () =>
	[...document.querySelectorAll('h2')].map((h) => h.textContent).find((t) => t.endsWith('volume'));

test('seven days show one bar per day', async () => {
	// spec: stats / Volume by day for short ranges / Seven days
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('.col')).toHaveLength(7));
	expect(urls('/api/stats/days')).toEqual(['/api/stats/days?from=2026-12-17&to=2026-12-23']);
	expect(title()).toBe('Daily volume');
	const labs = [...document.querySelectorAll('.axis .lab')].map((l) =>
		l.textContent.trim().replaceAll('\u00a0', ' ')
	);
	expect(labs[0]).toBe('Thu 17 Dec');
	expect(labs[6]).toBe('Wed 23 Dec');
});

test('back to weeks after a short range', async () => {
	// spec: stats / Volume by day for short ranges / Back to weeks
	routes['/api/stats/weeks'] = () => [week('2026-12-21'), week('2026-12-14')];
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('.col')).toHaveLength(7));
	[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')]
		.find((b) => b.textContent === '90 days')!
		.click();
	await vi.waitFor(() => expect(document.querySelectorAll('.col')).toHaveLength(2));
	expect(title()).toBe('Weekly volume');
	expect(document.querySelector('.col')!.getAttribute('aria-label')).toBe('Week of 14 Dec');
	expect(urls('/api/stats/days')).toHaveLength(1);
});

const button = (group: string, label: string) =>
	[...document.querySelectorAll<HTMLElement>(`[aria-label="${group}"] button`)].find(
		(b) => b.textContent === label
	)!;

test('daily bars have the weekly toggle, colors and hover summary', async () => {
	// spec: stats / Volume by day for short ranges (same toggle, colors and hover summary)
	const run = { group: 'all_run', moving_time_s: 3600, sessions: 1, distance_m: 12000, load: 50 };
	routes['/api/stats/days'] = (u) =>
		daysOf(u).map((d) => (d.date === '2026-12-19' ? { ...d, groups: [run] } : d));
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('.col')).toHaveLength(7));
	button('Volume', 'Distance').click();
	const col = document.querySelectorAll<HTMLElement>('.col')[2];
	col.dispatchEvent(new PointerEvent('pointerenter'));
	flushSync();
	expect(col.getAttribute('aria-label')!.replaceAll('\u00a0', ' ')).toBe('Sat 19 Dec');
	expect(col.querySelector<HTMLElement>('.seg')!.getAttribute('style')).toContain('--sport-');
	const tip = document.querySelector('[role="tooltip"]')!.textContent.replaceAll('\u00a0', ' ');
	expect(tip).toContain('Sat 19 Dec');
	expect(tip).toContain('12');
	expect(tip).toContain('km');
});

test.each([
	['2026-12-01', 'Daily volume'], // 7 days
	['2026-11-30', 'Weekly volume'] // 8 days
])('a custom range %s to 7 Dec shows %s', async (from, expected) => {
	// spec: stats / Volume by day for short ranges (at most 7 days)
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('.col')).toHaveLength(7));
	fetchMock.mockClear();
	document.querySelector<HTMLElement>('.trigger')!.click();
	await vi.waitFor(() => expect(document.querySelector('.pop')).not.toBeNull());
	const day = (iso: string) => document.querySelector<HTMLElement>(`.pop [data-date="${iso}"]`)!;
	if (!day(from)) document.querySelector<HTMLElement>('[aria-label="Previous month"]')!.click();
	await vi.waitFor(() => expect(day(from)).not.toBeNull());
	day(from).click();
	if (!day('2026-12-07')) document.querySelector<HTMLElement>('[aria-label="Next month"]')!.click();
	await vi.waitFor(() => expect(day('2026-12-07')).not.toBeNull());
	day('2026-12-07').click();
	await vi.waitFor(() => expect(urls('/api/stats/weeks').at(-1)).toContain('to=2026-12-07'));
	await vi.waitFor(() =>
		expect(document.querySelector('.sections')!.getAttribute('aria-busy')).toBe('false')
	);
	expect(title()).toBe(expected);
	// the first click is already a one-day range, so only the finished range counts
	const full = `/api/stats/days?from=${from}&to=2026-12-07`;
	expect(urls('/api/stats/days').includes(full)).toBe(expected === 'Daily volume');
});

test('the daily card keeps its bars until the longer range arrives', async () => {
	// spec: stats / Smooth range change of the Stats sections / No flash on range change
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('.col')).toHaveLength(7));
	pending = true;
	button('Range', '90 days').click();
	flushSync();
	expect(title()).toBe('Daily volume');
	expect(document.querySelectorAll('.col')).toHaveLength(7);
});

test('a failed daily request says the stats could not load', async () => {
	// spec: stats / Volume by day for short ranges (failure path)
	routes['/api/stats/days'] = () => {
		throw new Error('offline');
	};
	render();
	await vi.waitFor(() => expect(document.body.textContent).toContain('Could not load the stats.'));
});
