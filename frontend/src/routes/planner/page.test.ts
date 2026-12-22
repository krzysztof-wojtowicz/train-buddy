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

const SPORTS = [
	{ key: 'ride', name: 'Ride', family: 'ride', has_gps: true, indoor: false },
	{ key: 'run', name: 'Run', family: 'run', has_gps: true, indoor: false }
];
const act = {
	id: 'i1',
	name: 'Morning run',
	sport_key: 'run',
	moving_time_s: 1800,
	load: 30.4,
	distance_m: null,
	rpe: null,
	feel: null
};
const wk = (o: Record<string, unknown> = {}) => ({
	id: 1,
	date: '2026-12-24',
	sport_key: 'run',
	name: 'Easy run',
	description: '',
	manual_duration_s: null,
	manual_load: null,
	estimate: null,
	duration_s: 1800,
	load: 30,
	pushed: false,
	status: 'planned',
	activity: null,
	...o
});
const week = (
	monday: string,
	o: Record<string, unknown> = {},
	days: Record<number, object> = {}
) => {
	const start = Date.parse(`${monday}T00:00:00Z`);
	return {
		week_start: monday,
		push_state: 'empty',
		pushed_at: null,
		planned: { moving_time_s: 0, load: 0 },
		done: { moving_time_s: 0, load: 0 },
		days: Array.from({ length: 7 }, (_, i) => ({
			date: new Date(start + i * 86400000).toISOString().slice(0, 10),
			load: 0,
			ctl: 50,
			atl: 55,
			tsb: -5,
			projected: false,
			workouts: [],
			unplanned: [],
			...days[i]
		})),
		...o
	};
};

let weeks: Record<string, ReturnType<typeof week>>;
let sync = { configured: true };
let pushBody: object = { push_state: 'pushed', pushed_at: '2026-12-23T10:00:00Z', failed: [] };
let mounted: object[] = [];
const fetchMock = vi.fn((u: string, init?: RequestInit) => {
	let body: unknown = {};
	if (u === '/api/sports') body = SPORTS;
	else if (u === '/api/sync/status') body = sync;
	else if (u.startsWith('/api/plan/weeks/') && u.includes('/push')) body = pushBody;
	else if (u.startsWith('/api/plan/weeks/')) body = weeks[u.split('/').pop()!.split('?')[0]];
	if (body === undefined) throw new Error(`unexpected ${u}`);
	return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), init });
});

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(2026, 11, 23, 12));
	url.current = new URL('http://x/planner');
	weeks = { '2026-12-21': week('2026-12-21'), '2026-12-28': week('2026-12-28') };
	sync = { configured: true };
	vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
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
	mounted.push(mount(Page, { target: document.body }));
	await settle();
};
const text = () => document.body.textContent.replace(/\s+/g, ' ');
const btn = (label: string) =>
	[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === label)!;
const calls = (m: string) => fetchMock.mock.calls.filter((c) => c[1]?.method === m);
const days = () => [...document.querySelectorAll('section.day')];

test('opens on the current week', async () => {
	// spec: planner / Week grid / Opens on the current week
	await render();
	expect(days()).toHaveLength(7);
	expect(fetchMock).toHaveBeenCalledWith('/api/plan/weeks/2026-12-21?today=2026-12-23');
	expect(days()[2].getAttribute('aria-current')).toBe('date');
});

test('next week', async () => {
	// spec: planner / Week grid / Next week
	await render();
	btn('Next week').click();
	await settle();
	expect(nav.goto).toHaveBeenCalledWith('/planner?week=2026-12-28');
	expect(fetchMock).toHaveBeenCalledWith('/api/plan/weeks/2026-12-28?today=2026-12-23');
});

test('deep link to a week', async () => {
	// spec: planner / Week grid / Deep link to a week
	weeks['2027-01-04'] = week('2027-01-04');
	url.current = new URL('http://x/planner?week=2027-01-04');
	await render();
	expect(fetchMock).toHaveBeenCalledWith('/api/plan/weeks/2027-01-04?today=2026-12-23');
});

test('done workout links to its activity', async () => {
	// spec: planner / Day contents / Done workout
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{},
		{ 1: { workouts: [wk({ status: 'done', activity: act })] } }
	);
	await render();
	const a = document.querySelector<HTMLAnchorElement>('article a')!;
	expect(a.getAttribute('href')).toBe('/activities/i1');
	expect(a.textContent).toMatch(/30\s+min, load\s+30/);
	expect(text()).toContain('done');
});

test('skipped workout is muted', async () => {
	// spec: planner / Day contents / Skipped workout
	weeks['2026-12-21'] = week('2026-12-21', {}, { 1: { workouts: [wk({ status: 'skipped' })] } });
	await render();
	expect(document.querySelector('article.muted')!.textContent).toContain('skipped');
});

test('unplanned activity is listed', async () => {
	// spec: planner / Day contents / Unplanned activity
	weeks['2026-12-21'] = week('2026-12-21', {}, { 0: { unplanned: [act] } });
	await render();
	expect(days()[0].textContent).toContain('Morning run');
	expect(days()[0].textContent).toContain('unplanned');
});

test('add a workout reloads the week', async () => {
	// spec: planner / Add and edit workouts / Add a workout
	await render();
	btn('Add workout').click();
	await settle();
	const f = document.querySelector('form')!;
	const name = f.querySelector<HTMLInputElement>('input:not([type])')!;
	name.value = 'Threshold';
	name.dispatchEvent(new Event('input', { bubbles: true }));
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{},
		{ 0: { workouts: [wk({ name: 'Threshold', duration_s: 3600, load: 42 })] } }
	);
	f.requestSubmit();
	await settle();
	expect(calls('POST')[0][0]).toBe('/api/plan/workouts?today=2026-12-23');
	expect(document.querySelector('form')).toBeNull();
	expect(text()).toContain('Threshold');
	expect(text()).toContain('1 h 0 min, load 42');
});

test('delete a workout removes it from the day', async () => {
	// spec: planner / Add and edit workouts / Delete a workout
	weeks['2026-12-21'] = week('2026-12-21', {}, { 1: { workouts: [wk()] } });
	await render();
	document.querySelector<HTMLElement>('.open')!.click();
	await settle();
	weeks['2026-12-21'] = week('2026-12-21');
	btn('Delete').click();
	await settle();
	btn('Confirm delete').click();
	await settle();
	expect(calls('DELETE')[0][0]).toBe('/api/plan/workouts/1');
	expect(text()).not.toContain('Easy run');
});

test('drag to another day sends PUT with the new date and reloads', async () => {
	// spec: planner / Move workouts between days / Drag to another day
	weeks['2026-12-21'] = week('2026-12-21', {}, { 1: { workouts: [wk()] } });
	await render();
	document.querySelector('.open')!.dispatchEvent(new Event('dragstart', { bubbles: true }));
	const before = fetchMock.mock.calls.length;
	days()[4].dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
	await settle();
	const [u, init] = calls('PUT')[0] as unknown as [string, RequestInit];
	expect(u).toBe('/api/plan/workouts/1?today=2026-12-23');
	expect((JSON.parse(init.body as string) as { date: string }).date).toBe('2026-12-25');
	expect(fetchMock.mock.calls.length).toBeGreaterThan(before + 1);
});

test('change the date in the form', async () => {
	// spec: planner / Move workouts between days / Change the date in the form
	weeks['2026-12-21'] = week('2026-12-21', {}, { 1: { workouts: [wk()] } });
	await render();
	document.querySelector<HTMLElement>('.open')!.click();
	await settle();
	document.querySelector<HTMLElement>('.picker .trigger')!.click();
	await settle();
	document.querySelector<HTMLElement>('[data-date="2026-12-29"]')!.click();
	weeks['2026-12-21'] = week('2026-12-21');
	document.querySelector('form')!.requestSubmit();
	await settle();
	expect(
		(JSON.parse((calls('PUT')[0][1] as RequestInit).body as string) as { date: string }).date
	).toBe('2026-12-29');
	expect(text()).not.toContain('Easy run');
});

test('summary shows planned and done', async () => {
	// spec: planner / Week summary and projected form / Summary shown
	weeks['2026-12-21'] = week('2026-12-21', {
		planned: { moving_time_s: 9000, load: 120 },
		done: { moving_time_s: 5100, load: 65 }
	});
	await render();
	expect(text()).toContain('Planned 2 h 30 min, load 120');
	expect(text()).toContain('Done 1 h 25 min, load 65');
});

test('projected end of week', async () => {
	// spec: planner / Week summary and projected form / Projected end of week
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{},
		{ 6: { ctl: 51.4, atl: 58.2, tsb: -6.8, projected: true } }
	);
	await render();
	expect(text()).toContain('End of week (projected): Fitness 51, Fatigue 58, Form -7');
});

test('planner numbers use the mono font', async () => {
	// spec: app-shell / Typography / Numbers align in columns
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{},
		{ 6: { ctl: 51.4, atl: 58.2, tsb: -6.8, unplanned: [act] } }
	);
	await render();
	const nums = [...document.querySelectorAll('.num')].map((n) => n.textContent);
	expect(nums).toEqual(expect.arrayContaining(['51', '58', '-7', '30']));
	const unplanned = [...days()[6].querySelectorAll('.unplanned .num')].map((n) => n.textContent);
	expect(unplanned).toEqual(['30', '30']);
});

test('push the week', async () => {
	// spec: planner / Push from the Planner / Push the week
	weeks['2026-12-21'] = week('2026-12-21', { push_state: 'not_pushed' });
	await render();
	expect(text()).toContain('Not pushed');
	weeks['2026-12-21'] = week('2026-12-21', {
		push_state: 'pushed',
		pushed_at: '2026-12-23T10:00:00Z'
	});
	btn('Push').click();
	await settle();
	expect(calls('POST')[0][0]).toBe('/api/plan/weeks/2026-12-21/push');
	expect(text()).toMatch(/Pushed \S+/);
});

test('edit marks the week as not pushed', async () => {
	// spec: planner / Push from the Planner / Edit marks the week
	weeks['2026-12-21'] = week('2026-12-21', { push_state: 'pushed' }, { 1: { workouts: [wk()] } });
	await render();
	expect(text()).toContain('Pushed');
	document.querySelector<HTMLElement>('.open')!.click();
	await settle();
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{ push_state: 'not_pushed' },
		{ 1: { workouts: [wk()] } }
	);
	document.querySelector('form')!.requestSubmit();
	await settle();
	expect(text()).toContain('Not pushed');
});

test('push failed names the workout', async () => {
	// spec: planner / Push from the Planner / Push failed
	weeks['2026-12-21'] = week('2026-12-21', { push_state: 'not_pushed' });
	pushBody = {
		push_state: 'not_pushed',
		pushed_at: null,
		failed: [{ workout_id: 1, name: 'Easy run', detail: 'x' }]
	};
	await render();
	btn('Push').click();
	await settle();
	expect(document.querySelector('[role=alert]')!.textContent).toContain('Easy run');
	expect(text()).toContain('Not pushed');
});

test('sync not configured disables push and links to settings', async () => {
	// spec: planner / Push from the Planner / Sync not configured
	sync = { configured: false };
	await render();
	expect(btn('Push').disabled).toBe(true);
	expect(document.querySelector('a[href="/settings"]')).not.toBeNull();
});

test('nothing planned shows seven empty days and a hint', async () => {
	// spec: planner / Empty week / Nothing planned
	await render();
	expect(days()).toHaveLength(7);
	expect(text()).toContain('Add a workout');
});

test('push is primary, add is ghost', async () => {
	// spec: app-shell / Shared buttons / Same look on every screen
	await render();
	expect(btn('Push').dataset.variant).toBe('primary');
	expect(btn('Add workout').dataset.variant).toBe('ghost');
});
