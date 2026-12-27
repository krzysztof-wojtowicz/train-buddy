import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import MonthCalendar from '#lib/MonthCalendar.svelte';
import source from '#lib/MonthCalendar.svelte?raw';
import type { Sport } from '#lib/api.js';
import Host from './MonthCalendarHost.test.svelte';

const sports = [{ key: 'Run', family: 'run' }];
let mounted: object[] = [];
const urls: string[] = [];
const week = (monday: string, days: unknown[] = []) => ({ week_start: monday, days });

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(2026, 11, 21));
	urls.length = 0;
	pending.length = 0;
	deferring = false;
});
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const mondaysFrom = (url: string) => {
	const first = url.match(/from=([\d-]+)/)![1];
	return Array.from({ length: 6 }, (_, i) =>
		new Date(Date.parse(first) + 7 * i * 86400000).toISOString().slice(0, 10)
	);
};
const ok = (body: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
/** Answers both requests of the calendar; `days` maps a Monday to the days of that week. */
const serve = (days: Record<string, unknown[]> = {}, events: unknown[] | null = []) => {
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => {
			urls.push(url);
			if (url.startsWith('/api/season/events'))
				return events ? ok(events) : Promise.resolve({ ok: false, status: 500 });
			return ok(mondaysFrom(url).map((m) => week(m, days[m])));
		})
	);
};
const render = () =>
	mounted.push(mount(MonthCalendar as never, { target: document.body, props: { sports } }));

let deferring = false;
const pending: (() => void)[] = [];
const setup = () => {
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => {
			urls.push(url);
			if (url.startsWith('/api/season/events')) return ok([]);
			const leak = {
				date: '2026-12-30',
				workouts: [],
				unplanned: [{ id: 'z', name: 'Leak', sport_key: 'Run' }]
			};
			const late = deferring; // decided at request time
			const body = mondaysFrom(url).map((m) => week(m, late ? [leak] : []));
			const res = { ok: true, json: () => Promise.resolve(body) };
			if (!late) return Promise.resolve(res);
			return new Promise((r) => pending.push(() => r(res))); // each request has its own resolver
		})
	);
	render();
};
const tick = async () => {
	for (let i = 0; i < 30; i++) await Promise.resolve();
	flushSync();
};
const next = () => document.querySelector<HTMLButtonElement>('[aria-label="Next month"]')!.click();
const prev = () =>
	document.querySelector<HTMLButtonElement>('[aria-label="Previous month"]')!.click();

test('spec: dashboard / Month calendar / Next month', async () => {
	setup();
	await tick();
	expect(document.body.textContent).toContain('December 2026');
	next();
	await tick();
	expect(document.body.textContent).toContain('January 2027');
	expect(urls.filter((u) => u.startsWith('/api/plan/')).at(-1)).toBe(
		'/api/plan/weeks?from=2026-12-28&count=6&today=2026-12-21'
	);
});

test('a stale response of a previous month is ignored', async () => {
	setup();
	await tick();
	deferring = true;
	next(); // January: its requests stay pending
	await tick();
	deferring = false;
	prev(); // back to December, loads at once
	await tick();
	pending.forEach((r) => r()); // January answers arrive late, carrying a December-visible day
	await tick();
	expect(document.body.textContent).toContain('December 2026');
	expect(document.querySelectorAll('.cell').length).toBe(42);
	expect(document.querySelector('[aria-label="Leak"]')).toBeNull();
});

test('dots carry accessible names', async () => {
	const run = { id: 'x', name: 'Morning run', sport_key: 'Run' };
	serve({ '2026-12-14': [{ date: '2026-12-20', workouts: [], unplanned: [run] }] });
	render();
	await tick();
	expect(document.querySelector('[aria-label="Morning run"]')).not.toBeNull();
});

test('a failed load shows an error and an empty grid', async () => {
	vi.stubGlobal(
		'fetch',
		vi.fn(() => Promise.resolve({ ok: false, status: 500, json: () => ({}) }))
	);
	mounted.push(mount(MonthCalendar as never, { target: document.body, props: { sports } }));
	await tick();
	expect(document.body.textContent).toContain('Could not load the calendar');
	expect(document.querySelectorAll('.cell').length).toBe(42);
});

// two dots and the count fit the narrowest column, three and the count do not
test.each([
	[3, 3, ''],
	[4, 2, '+2'],
	[5, 2, '+3'],
	[12, 2, '+10']
])('a day with %i entries shows %i dots and "%s"', async (entries, dots, more) => {
	// spec: dashboard / Calendar keeps its size while loading / Busy day
	const unplanned = Array.from({ length: entries }, (_, i) => ({
		id: `${i}`,
		name: `r${i}`,
		sport_key: 'Run'
	}));
	serve({ '2026-12-14': [{ date: '2026-12-20', workouts: [], unplanned }] });
	render();
	await tick();
	expect(document.querySelectorAll('.cell i')).toHaveLength(dots);
	expect(document.querySelector('.more')?.textContent ?? '').toBe(more);
});

test('spec: dashboard / Month calendar / Back to today', async () => {
	setup();
	await tick();
	next();
	next();
	next();
	await tick();
	expect(document.body.textContent).toContain('March 2027');
	const today = () => document.querySelector<HTMLButtonElement>('[aria-label="Today"]')!;
	today().click();
	await tick();
	expect(document.body.textContent).toContain('December 2026');
	expect(today().disabled).toBe(true);
	expect(document.querySelector('.cell.today')!.textContent).toContain('21');
});

test('spec: dashboard / Calendar day dots / Single entry shows only its dot', async () => {
	const act = { id: '1', name: 'a1', sport_key: 'gravel_ride' };
	serve({ '2026-12-14': [{ date: '2026-12-20', workouts: [], unplanned: [act] }] });
	render();
	await tick();
	const cell = [...document.querySelectorAll('.cell')].find((c) =>
		c.textContent.trim().startsWith('20')
	)!;
	expect(cell.querySelectorAll('i').length).toBe(1);
	expect(document.querySelector('[data-sport-icon]')).toBeNull();
});

test('spec: dashboard / Calendar day dots / Busy day', async () => {
	const unplanned = [1, 2, 3, 4, 5].map((i) => ({ id: `${i}`, name: `a${i}`, sport_key: 'Run' }));
	serve({ '2026-12-14': [{ date: '2026-12-20', workouts: [], unplanned }] });
	render();
	await tick();
	expect(document.querySelectorAll('.dots i')).toHaveLength(2);
	expect(document.querySelector('.dots .more')!.textContent).toBe('+3');
});

const link = (label: string) =>
	document.querySelector<HTMLAnchorElement>(`a[aria-label="Week of ${label}"]`)!;
const css = () => source.replace(/\s+/g, ' ');

test('spec: dashboard / Calendar week links / Press an empty day', async () => {
	serve();
	render();
	await tick();
	const row = link('21 Dec').closest('.week')!;
	expect([...row.querySelectorAll('.cell')].map((c) => c.textContent.trim())).toContain('24');
	expect(link('21 Dec').getAttribute('href')).toBe('/planner?week=2026-12-21');
	// the link covers the whole row and nothing above it takes the press
	expect(css()).toMatch(/\.link \{ position: absolute; inset: 0;/);
	expect(css()).toMatch(/\.cell, \.ribbon \{ pointer-events: none;/);
});

test('spec: dashboard / Calendar week links / Week without entries', async () => {
	serve();
	render();
	await tick();
	const links = [...document.querySelectorAll('.week > a')];
	expect(links).toHaveLength(6);
	expect(links[0].getAttribute('href')).toBe('/planner?week=2026-11-30');
	expect(document.querySelectorAll('.cell a, a.cell')).toHaveLength(0);
});

test('spec: dashboard / Calendar week links / Hover a week', async () => {
	serve();
	render();
	await tick();
	expect(document.querySelectorAll('.week')[0].querySelectorAll('.cell')).toHaveLength(7);
	expect(css()).toContain('.week:hover {');
	expect(css()).not.toContain('.cell:hover');
});

test('dots take their sport color when the sports arrive after the weeks', async () => {
	// spec: dashboard / Calendar day dots / Done and planned days
	const run = { id: 'a', name: 'Run', sport_key: 'Run' };
	serve({ '2026-12-21': [{ date: '2026-12-21', workouts: [], unplanned: [run] }] });
	const host: { set: (s: Sport[]) => void } = mount(Host, { target: document.body });
	mounted.push(host);
	await tick();
	const dot = () => document.querySelector<HTMLElement>('.dots i')!;
	expect(dot().style.getPropertyValue('--c')).toBe('var(--sport-other)');
	host.set([{ key: 'Run', name: 'Run', family: 'run', has_gps: true, indoor: false }]);
	flushSync();
	expect(dot().style.getPropertyValue('--c')).toBe('var(--sport-run)');
});

const event = (name: string, start: string, end: string, type = 'camp', priority?: string) => ({
	id: name.length,
	name,
	type,
	priority: priority ?? null,
	start_date: start,
	end_date: end
});
const ribbonsOf = (label: string) => [
	...link(label).closest('.week')!.querySelectorAll<HTMLElement>('.ribbon')
];

test('spec: dashboard / Calendar event ribbons / Event across two weeks', async () => {
	serve({}, [event('Alps', '2026-12-18', '2026-12-22')]);
	render();
	await tick();
	expect(urls).toContain('/api/season/events?from=2026-11-30&to=2027-01-10');
	const [first] = ribbonsOf('14 Dec');
	const [second] = ribbonsOf('21 Dec');
	expect(first.style.gridColumn).toBe('5 / 8');
	expect(second.style.gridColumn).toBe('1 / 3');
	expect(first.style.background).toBe('var(--event-camp)');
	expect(document.querySelectorAll('.ribbon')).toHaveLength(2);
});

test('spec: dashboard / Calendar event ribbons / No visible name', async () => {
	serve({}, [event('City Half', '2026-12-20', '2026-12-20', 'race', 'A')]);
	render();
	await tick();
	const [ribbon] = ribbonsOf('14 Dec');
	expect(ribbon.style.gridColumn).toBe('7 / 8');
	expect(ribbon.style.background).toBe('var(--event-race-a)');
	expect(ribbon.textContent).toBe('');
	expect(ribbon.getAttribute('role')).toBe('img');
	expect(ribbon.getAttribute('aria-label')).toBe('City Half');
});

test('overlapping events are layered as in the Planner', async () => {
	// spec: dashboard / Calendar event ribbons / Event across two weeks (edge: overlap)
	serve({}, [
		event('City Half', '2026-12-19', '2026-12-19', 'race', 'A'),
		event('Alps', '2026-12-18', '2026-12-20')
	]);
	render();
	await tick();
	// one lane, the shortest drawn last and so on top
	expect(ribbonsOf('14 Dec').map((r) => r.getAttribute('aria-label'))).toEqual([
		'Alps',
		'City Half'
	]);
});

test('spec: dashboard / Calendar event ribbons / Events unavailable', async () => {
	const run = { id: 'x', name: 'Morning run', sport_key: 'Run' };
	serve({ '2026-12-14': [{ date: '2026-12-20', workouts: [], unplanned: [run] }] }, null);
	render();
	await tick();
	expect(document.querySelector('[aria-label="Morning run"]')).not.toBeNull();
	expect(document.querySelectorAll('.ribbon')).toHaveLength(0);
	expect(document.body.textContent).not.toContain('Could not load the calendar');
});

test('a long event fills every row, and a failed reload leaves no old ribbons', async () => {
	// spec: dashboard / Calendar event ribbons / Events unavailable (edge: month change)
	serve({}, [event('Winter', '2026-11-01', '2027-03-01')]);
	render();
	await tick();
	expect(
		[...document.querySelectorAll<HTMLElement>('.ribbon')].map((r) => r.style.gridColumn)
	).toEqual(Array(6).fill('1 / 8'));
	serve({}, null);
	next();
	await tick();
	expect(urls).toContain('/api/season/events?from=2026-12-28&to=2027-02-07');
	expect(document.querySelectorAll('.ribbon')).toHaveLength(0);
	expect(document.body.textContent).not.toContain('Could not load the calendar');
});

test('spec: dashboard / Calendar keeps its size while loading / Next month', async () => {
	const act = { id: '1', name: 'Kept', sport_key: 'Run' };
	serve({ '2026-12-28': [{ date: '2026-12-30', workouts: [], unplanned: [act] }] });
	render();
	await tick();
	vi.stubGlobal(
		'fetch',
		vi.fn(() => new Promise(() => {}))
	);
	next(); // January never answers: the former content stays
	await tick();
	expect(document.querySelector('[aria-label="Kept"]')).not.toBeNull();
	expect(document.querySelector('.skeleton')).toBeNull();
});

test('spec: dashboard / Calendar keeps its size while loading / Busy day', () => {
	// structure only; row heights are checked by hand
	expect(css()).toMatch(/\.dots \{[^}]*flex-wrap: nowrap;[^}]*height: 1\.25rem;/);
});
