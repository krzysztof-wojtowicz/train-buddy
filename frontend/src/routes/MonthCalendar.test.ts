import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import MonthCalendar from '#lib/MonthCalendar.svelte';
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

let deferring = false;
const pending: (() => void)[] = [];
const setup = () => {
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => {
			urls.push(url);
			const monday = url.match(/weeks\/([\d-]+)/)![1];
			const leak = {
				date: '2026-12-30',
				workouts: [],
				unplanned: [{ id: 'z', name: 'Leak', sport_key: 'Run' }]
			};
			const body = week(monday, deferring ? [leak] : []); // decided at request time
			const res = { ok: true, json: () => Promise.resolve(body) };
			if (!deferring) return Promise.resolve(res);
			return new Promise((r) => pending.push(() => r(res))); // each request has its own resolver
		})
	);
	mounted.push(mount(MonthCalendar as never, { target: document.body, props: { sports } }));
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
	expect(urls.at(-1)).toContain('weeks/2027-02-01');
	expect(urls.some((u) => u.includes('weeks/2026-12-28'))).toBe(true);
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
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => {
			const monday = url.match(/weeks\/([\d-]+)/)![1];
			const days =
				monday === '2026-12-14'
					? [
							{
								date: '2026-12-20',
								workouts: [],
								unplanned: [{ id: 'x', name: 'Morning run', sport_key: 'Run' }]
							}
						]
					: [];
			return Promise.resolve({ ok: true, json: () => Promise.resolve(week(monday, days)) });
		})
	);
	mounted.push(mount(MonthCalendar as never, { target: document.body, props: { sports } }));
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

test('more than three entries show +n', async () => {
	const unplanned = [1, 2, 3, 4, 5].map((i) => ({ id: `${i}`, name: `r${i}`, sport_key: 'Run' }));
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => {
			const monday = url.match(/weeks\/([\d-]+)/)![1];
			const days = monday === '2026-12-14' ? [{ date: '2026-12-20', workouts: [], unplanned }] : [];
			return Promise.resolve({ ok: true, json: () => Promise.resolve(week(monday, days)) });
		})
	);
	mounted.push(mount(MonthCalendar as never, { target: document.body, props: { sports } }));
	await tick();
	expect(document.body.textContent).toContain('+2');
	expect(document.querySelectorAll('.cell i').length).toBe(3);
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
	const act = (id: string, sport_key: string) => ({ id, name: `a${id}`, sport_key });
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => {
			const monday = url.match(/weeks\/([\d-]+)/)![1];
			const days =
				monday === '2026-12-14'
					? [{ date: '2026-12-20', workouts: [], unplanned: [act('1', 'gravel_ride')] }]
					: [];
			return Promise.resolve({ ok: true, json: () => Promise.resolve(week(monday, days)) });
		})
	);
	mounted.push(mount(MonthCalendar as never, { target: document.body, props: { sports } }));
	await tick();
	const cell = [...document.querySelectorAll('.cell')].find((c) =>
		c.textContent.trim().startsWith('20')
	)!;
	expect(cell.querySelectorAll('i').length).toBe(1);
	expect(document.querySelector('[data-sport-icon]')).toBeNull();
	expect(cell.getAttribute('href')).toBe('/planner?week=2026-12-14');
	const empty = [...document.querySelectorAll('.cell')].find((c) =>
		c.textContent.trim().startsWith('10')
	)!;
	expect(empty.getAttribute('href')).toBeNull();
});

test('dots take their sport color when the sports arrive after the weeks', async () => {
	// spec: dashboard / Calendar day dots / Done and planned days
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => {
			const monday = url.match(/weeks\/([\d-]+)/)![1];
			const day = {
				date: '2026-12-21',
				workouts: [],
				unplanned: [{ id: 'a', name: 'Run', sport_key: 'Run' }]
			};
			const body = week(monday, monday === '2026-12-21' ? [day] : []);
			return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
		})
	);
	const host: { set: (s: Sport[]) => void } = mount(Host, { target: document.body });
	mounted.push(host);
	await tick();
	const dot = () => document.querySelector<HTMLElement>('.dots i')!;
	expect(dot().style.getPropertyValue('--c')).toBe('var(--sport-other)');
	host.set([{ key: 'Run', name: 'Run', family: 'run', has_gps: true, indoor: false }]);
	flushSync();
	expect(dot().style.getPropertyValue('--c')).toBe('var(--sport-run)');
});
