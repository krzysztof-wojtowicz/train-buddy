import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

const nav = vi.hoisted(() => ({ goto: vi.fn(() => Promise.resolve()) }));
const url = vi.hoisted(() => ({ current: new URL('http://x/planner') }));
vi.mock('$app/navigation', () => nav);
vi.mock('$app/state', () => ({
	page: {
		get url() {
			return url.current;
		}
	}
}));

import Page from './+page.svelte';

const days = (monday: string) =>
	Array.from({ length: 7 }, (_, i) => ({
		date: new Date(Date.parse(`${monday}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10),
		load: 0,
		ctl: 50,
		atl: 55,
		tsb: -5,
		projected: false,
		workouts: [],
		unplanned: []
	}));
const trip = {
	id: 7,
	type: 'trip',
	name: 'Alps',
	start_date: '2026-12-24',
	end_date: '2026-12-25',
	priority: null,
	note: ''
};
const mazury = { ...trip, id: 8, type: 'race', name: 'Mazury Cup', priority: 'A' };
let events: object[] = [];
const fetchMock = vi.fn((u: string) => {
	let body: unknown = {};
	if (u === '/api/sports') body = [];
	else if (u === '/api/sync/status') body = { configured: true };
	else if (u.startsWith('/api/plan/weeks/')) {
		const monday = u.split('/').pop()!.split('?')[0];
		body = {
			week_start: monday,
			push_state: 'empty',
			pushed_at: null,
			planned: { moving_time_s: 0, load: 0 },
			done: { moving_time_s: 0, load: 0 },
			days: days(monday)
		};
	} else if (u.startsWith('/api/season/summary'))
		body = {
			next_race: null,
			next_a_race: null,
			fitness: { ctl: 50, tsb: -5, ctl_change: 0, tsb_change: 0 },
			week: { planned_load: 0, done_load: 0 },
			completion_pct: null,
			upcoming: []
		};
	else if (u.startsWith('/api/season/events')) body = events;
	else if (u.startsWith('/api/season/'))
		body = { year: Number(u.split('/').pop()!.split('?')[0]), weeks: [], events: [] };
	return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
});
let m: object | undefined;

beforeEach(() => {
	events = [];
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(2026, 11, 23, 12));
	url.current = new URL('http://x/planner');
	vi.stubGlobal('fetch', fetchMock);
	Element.prototype.scrollIntoView = () => {};
});
afterEach(() => {
	if (m) void unmount(m);
	m = undefined;
	document.body.innerHTML = '';
	vi.useRealTimers();
	vi.unstubAllGlobals();
	fetchMock.mockClear();
	nav.goto.mockClear();
});

const settle = async () => {
	await new Promise((r) => setTimeout(r, 0));
	flushSync();
};
const render = async () => {
	m = mount(Page, { target: document.body });
	await settle();
};
const btn = (label: string) =>
	[...document.querySelectorAll('button')].find(
		(b) => (b.getAttribute('aria-label') ?? b.textContent.trim()) === label
	)!;
const seasonCalls = () =>
	fetchMock.mock.calls.map((c) => c[0]).filter((u) => /^\/api\/season\/\d{4}/.test(u));

test('Change the year', async () => {
	/** spec: season-plan / Year calendar (year in URL) / Change the year */
	await render();
	expect(seasonCalls()).toEqual(['/api/season/2026?today=2026-12-23']);
	btn('Next year').click();
	expect(nav.goto).toHaveBeenCalledWith(expect.stringContaining('year=2027'));
	url.current = new URL('http://x/planner?year=2027');
	await settle();
	expect(seasonCalls().at(-1)).toBe('/api/season/2027?today=2026-12-23');
	expect(document.querySelector('.season')!.textContent).toContain('2027');
});

test('Desktop sections', async () => {
	/** spec: planner / Planner sections / Desktop sections (order and summary column class) */
	await render();
	const week = document.querySelector('.weekview')!;
	const season = document.querySelector('.season')!;
	expect(week.compareDocumentPosition(season) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	expect(season.querySelector('.summary-col')).not.toBeNull();
	expect(week.contains(season)).toBe(false);
});

test('Phone sections', async () => {
	/** spec: planner / Planner sections / Phone sections */
	await render();
	const season = document.querySelector('.season')!;
	const [sum, cal] = [
		season.querySelector('.summary-col')!,
		season.querySelector('.calendar-col')!
	];
	expect(sum.compareDocumentPosition(cal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	expect(document.querySelector('.weekview .bar')).not.toBeNull();
});

test('Race chip', async () => {
	/** spec: planner / Events in the week view / Race chip */
	events = [mazury];
	url.current = new URL('http://x/planner?week=2026-12-21');
	await render();
	const chips = [...document.querySelectorAll<HTMLElement>('.evchip')].filter((c) =>
		c.textContent.includes('A · Mazury Cup')
	);
	expect(chips).toHaveLength(2);
	expect(chips[0].style.background).toContain('--event-race-a');
});

test('Open an event from a chip', async () => {
	/** spec: planner / Events in the week view / Open an event from a chip */
	events = [trip];
	url.current = new URL('http://x/planner?week=2026-12-21');
	await render();
	document.querySelector<HTMLElement>('.evchip')!.click();
	flushSync();
	const name = document.querySelector<HTMLInputElement>('dialog input[name="name"]')!;
	expect(name.value).toBe('Alps');
	const before = fetchMock.mock.calls.length;
	name.value = 'Alps 2';
	name.dispatchEvent(new Event('input', { bubbles: true }));
	document.querySelector<HTMLFormElement>('#event-form')!.requestSubmit();
	await settle();
	await settle();
	const after = fetchMock.mock.calls.slice(before).map((c) => c[0]);
	expect(after[0]).toBe('/api/season/events/7');
	for (const p of ['/api/season/2026', '/api/season/summary', '/api/season/events?'])
		expect(after.some((u) => u.startsWith(p))).toBe(true);
	expect(document.querySelector('dialog')).toBeNull();
});

test('Chip for an event spanning the week edge shows only on week days', async () => {
	events = [{ ...trip, start_date: '2026-12-18', end_date: '2026-12-22' }];
	url.current = new URL('http://x/planner?week=2026-12-21');
	await render();
	expect(document.querySelectorAll('.evchip')).toHaveLength(2);
});

test.each([
	['?year=2027', 'Previous year', 'year=2026'],
	['?year=2026', 'Previous year', 'year=2025']
])('Year navigation %s %s', async (q, label, expected) => {
	url.current = new URL(`http://x/planner${q}`);
	await render();
	btn(label).click();
	expect(nav.goto).toHaveBeenCalledWith(expect.stringContaining(expected));
});

test('Invalid ?year= falls back to the current year', async () => {
	url.current = new URL('http://x/planner?year=abc');
	await render();
	expect(seasonCalls()).toEqual(['/api/season/2026?today=2026-12-23']);
});

test('Add a race from the summary presets the race type', async () => {
	/** spec: season-plan / Season summary / No races ahead */
	await render();
	btn('Add a race').click();
	flushSync();
	expect(document.body.textContent).toContain('ABC');
});
