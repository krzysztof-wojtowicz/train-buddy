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
const SUMMARY = {
	next_race: null,
	next_a_race: null,
	fitness: { ctl: 50, tsb: -5, ctl_change: 0, tsb_change: 0 },
	week: { planned_load: 0, done_load: 0 },
	completion_pct: null,
	upcoming: []
};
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
	note: '',
	steps: [],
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
let hold: { fail: boolean } | undefined;
let release: () => void = () => {};
const fetchMock = vi.fn((u: string, init?: RequestInit) => {
	if (hold && init?.method === 'PUT')
		return new Promise((res) => {
			release = () => res({ ok: !hold!.fail, status: hold!.fail ? 500 : 200, json: () => ({}) });
		});
	let body: unknown = {};
	if (u === '/api/sports') body = SPORTS;
	else if (u === '/api/sync/status') body = sync;
	else if (u.startsWith('/api/season/events')) body = [];
	else if (u.startsWith('/api/season/summary')) body = SUMMARY;
	else if (u.startsWith('/api/season/')) body = { year: 2026, weeks: [], events: [] };
	else if (u.startsWith('/api/plan/weeks/') && u.includes('/push')) body = pushBody;
	else if (u.startsWith('/api/plan/weeks/')) body = weeks[u.split('/').pop()!.split('?')[0]];
	if (body === undefined) throw new Error(`unexpected ${u}`);
	return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), init });
});

beforeEach(() => {
	hold = undefined;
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
	vi.restoreAllMocks();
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
	[...document.querySelectorAll('button')].find(
		(b) => (b.getAttribute('aria-label') ?? b.textContent.trim()) === label
	)!;
const calls = (m: string) => fetchMock.mock.calls.filter((c) => c[1]?.method === m);
const days = () => [...document.querySelectorAll('section.day')];
// happy-dom has no layout: the seven days are 100 px wide columns, tiles stack 50 px high inside.
function layout() {
	// happy-dom rejects a cancelled animation, which a browser does not.
	Element.prototype.animate = () =>
		({ cancel() {}, finish() {}, finished: Promise.resolve() }) as never;
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const day = this.closest('section.day');
		const i = day ? days().indexOf(day) : 0;
		const tiles = day ? [...day.querySelectorAll('[data-tile]')] : [];
		const t = tiles.indexOf(this.closest('[data-tile]')!);
		const top = this.matches('section.day') || t < 0 ? 0 : 50 + t * 50;
		const height = this.matches('section.day') ? 400 : 50;
		return {
			top,
			bottom: top + height,
			left: i * 100,
			right: i * 100 + 100,
			width: 100,
			height,
			x: i * 100,
			y: top
		} as DOMRect;
	});
}
const ptr = (target: EventTarget, type: string, x: number, y: number) => {
	target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }));
	flushSync();
};
const lift = (x: number, y: number) => {
	ptr(document.querySelector('.open')!, 'pointerdown', x, y);
	ptr(window, 'pointermove', x + 20, y + 20);
};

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
	const a = document.querySelector<HTMLAnchorElement>('section.day a')!;
	expect(a.getAttribute('href')).toBe('/activities/i1');
	expect(a.textContent).toContain('Planned: Easy run');
	expect(document.querySelector('article')).toBeNull();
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
	expect(days()[0].textContent).not.toContain('Planned:');
});

test('add a workout reloads the week', async () => {
	// spec: planner / Add and edit workouts with steps / Add a workout
	await render();
	btn('Add workout').click();
	await settle();
	const before = fetchMock.mock.calls.filter((c) => c[0].startsWith('/api/season/summary')).length;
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
	// spec: season-plan / Season summary (design D4: reload after a workout save)
	expect(
		fetchMock.mock.calls.filter((c) => c[0].startsWith('/api/season/summary')).length
	).toBeGreaterThan(before);
	expect(document.querySelector('form')).toBeNull();
	expect(text()).toContain('Threshold');
	expect(text()).toMatch(/1 h 0 min 42/);
});

test('delete a workout removes it from the day', async () => {
	// spec: planner / Add and edit workouts with steps / Delete a workout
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
	layout();
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	const before = fetchMock.mock.calls.length;
	lift(310, 60);
	ptr(window, 'pointermove', 510, 100);
	ptr(window, 'pointerup', 510, 100);
	await settle();
	const [u, init] = calls('PUT')[0] as unknown as [string, RequestInit];
	expect(u).toBe('/api/plan/workouts/1?today=2026-12-23&position=0');
	expect((JSON.parse(init.body as string) as { date: string }).date).toBe('2026-12-26');
	expect(fetchMock.mock.calls.length).toBeGreaterThan(before + 1);
});

const putBody = () => ({
	url: calls('PUT')[0][0],
	body: JSON.parse((calls('PUT')[0][1] as RequestInit).body as string) as { date: string }
});

test('drop above another workout sends the slot as position', async () => {
	// spec: planner / Order within a day / Drop above another workout
	layout();
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{},
		{
			3: { workouts: [wk()] },
			5: { workouts: [wk({ id: 2, name: 'Easy run' }), wk({ id: 3, name: 'Strength' })] }
		}
	);
	await render();
	lift(310, 60);
	ptr(window, 'pointermove', 510, 55);
	ptr(window, 'pointerup', 510, 55);
	await settle();
	expect(putBody().url).toContain('position=0');
	expect(putBody().body.date).toBe('2026-12-26');
});

test('reorder within a day sends the slot as position', async () => {
	// spec: planner / Order within a day / Reorder within a day
	layout();
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{},
		{ 3: { workouts: [wk({ id: 2, name: 'Easy run' }), wk({ id: 3, name: 'Strength' })] } }
	);
	await render();
	ptr(document.querySelectorAll('.open')[1], 'pointerdown', 310, 110);
	ptr(window, 'pointermove', 330, 55);
	ptr(window, 'pointerup', 330, 55);
	await settle();
	expect(putBody().url).toContain('position=0');
	expect(putBody().body.date).toBe('2026-12-24');
});

const dateOf = (d: string) => document.querySelector(`[data-date="${d}"]`)!;

test('a drop is placed in the target day before the request resolves', async () => {
	// spec: planner / Move workouts between days / on release the tile settles there
	layout();
	hold = { fail: false };
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	lift(310, 60);
	ptr(window, 'pointermove', 510, 100);
	ptr(window, 'pointerup', 510, 100);
	await settle();
	expect(dateOf('2026-12-26').querySelector('.open')).not.toBeNull();
	expect(dateOf('2026-12-24').querySelector('.open')).toBeNull();
	release();
	await settle();
});

test('a failed move restores the tile and shows the error', async () => {
	// spec: planner / Move workouts between days / on release the tile settles there
	layout();
	hold = { fail: true };
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	lift(310, 60);
	ptr(window, 'pointermove', 510, 100);
	ptr(window, 'pointerup', 510, 100);
	await settle();
	release();
	await settle();
	expect(dateOf('2026-12-24').querySelector('.open')).not.toBeNull();
	expect(dateOf('2026-12-26').querySelector('.open')).toBeNull();
	expect(text()).toContain('Could not move the workout');
});

test('a failed move does not restore after the week changed', async () => {
	// spec: planner / Move workouts between days / on release the tile settles there
	layout();
	hold = { fail: true };
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	lift(310, 60);
	ptr(window, 'pointermove', 510, 100);
	ptr(window, 'pointerup', 510, 100);
	await settle();
	url.current = new URL('http://x/planner?week=2026-12-28');
	btn('Next week').click();
	await settle();
	release();
	await settle();
	expect(document.querySelector('.open')).toBeNull();
	expect(text()).toContain('Could not move the workout');
});

test('a click without movement opens the dialog', async () => {
	// spec: planner / Planned tiles (open on click)
	layout();
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	ptr(document.querySelector('.open')!, 'pointerdown', 310, 60);
	ptr(window, 'pointerup', 310, 60);
	(document.querySelector('.open') as HTMLElement).click();
	flushSync();
	expect(document.querySelector('dialog')).not.toBeNull();
});

test('a release after a drag does not open the dialog', async () => {
	// spec: planner / Move workouts between days (drag is not a click)
	layout();
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	lift(310, 60);
	ptr(window, 'pointermove', 310, 100);
	ptr(window, 'pointerup', 310, 100);
	(document.querySelector('.open') as HTMLElement).click();
	flushSync();
	expect(document.querySelector('dialog')).toBeNull();
});

test('placeholder in the target day', async () => {
	// spec: planner / Move workouts between days / Placeholder in the target day
	layout();
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	lift(310, 60);
	ptr(window, 'pointermove', 510, 100);
	expect(days()[5].querySelector('.ph')).not.toBeNull();
	expect(days()[3].querySelector('.open')).toBeNull();
	expect(document.querySelector('.float')).not.toBeNull();
	expect(calls('PUT')).toHaveLength(0);
});

test('Escape cancels a tile drag', async () => {
	// spec: planner / Move workouts between days / Placeholder in the target day (cancel)
	layout();
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	lift(310, 60);
	ptr(window, 'pointermove', 510, 100);
	window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
	flushSync();
	expect(document.querySelector('.ph')).toBeNull();
	expect(days()[3].querySelector('.open')).not.toBeNull();
	expect(calls('PUT')).toHaveLength(0);
});

test('change the date in the form', async () => {
	// spec: planner / Move workouts between days / Change the date in the form
	weeks['2026-12-21'] = week('2026-12-21', {}, { 1: { workouts: [wk()] } });
	await render();
	document.querySelector<HTMLElement>('.open')!.click();
	await settle();
	document.querySelector<HTMLElement>('form .trigger')!.click();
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

test('day header marks projected form', async () => {
	// spec: planner / Day contents / Day form
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{},
		{
			3: { ctl: 50, atl: 59, tsb: -9.4, projected: true },
			1: { ctl: 50, atl: 55, tsb: -5, projected: false }
		}
	);
	await render();
	expect(days()[3].textContent).toContain('Form -9');
	expect(days()[3].textContent).not.toContain('projected');
	expect(days()[3].querySelector('.tsb')!.classList.contains('projected')).toBe(true);
});

test('past day form is regular type', async () => {
	// spec: planner / Day contents / Past day form
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{},
		{ 1: { ctl: 50, atl: 55, tsb: -5, projected: false } }
	);
	await render();
	expect(days()[1].textContent).toContain('Form -5');
	expect(days()[1].querySelector('.tsb')!.classList.contains('projected')).toBe(false);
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
	const tile = [...days()[6].querySelectorAll('a .num')].map((n) => n.textContent);
	expect(tile).toEqual(['30', '30']);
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

test('far future week', async () => {
	// spec: planner / Week grid / Far future week
	url.current = new URL('http://x/planner?week=2027-02-15');
	weeks['2027-02-15'] = week('2027-02-15');
	await render();
	btn('Next week').click();
	await settle();
	expect(nav.goto).toHaveBeenCalledWith('/planner?week=2027-02-22');
});

test('pick from the week list', async () => {
	// spec: planner / Week grid / Pick from the week list
	await render();
	document.querySelector<HTMLElement>('.trigger')!.click();
	await settle();
	const opts = [...document.querySelectorAll('[role=option]')].map((o) => o.textContent.trim());
	expect(opts).toHaveLength(13);
	expect(opts).toContain('This week');
	[...document.querySelectorAll<HTMLElement>('[role=option]')]
		.find((o) => o.textContent.trim() === 'Next week')!
		.click();
	await settle();
	expect(nav.goto).toHaveBeenCalledWith('/planner?week=2026-12-28');
});

test('planned tile', async () => {
	// spec: planner / Planned tiles / Planned tile
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{},
		{
			3: {
				workouts: [
					wk({
						duration_s: 4200,
						load: 85,
						steps: [{}],
						estimate: {
							duration_s: 4200,
							load: 85,
							complete: true,
							missing: [],
							segments: [{ type: 'interval', duration_s: 4200, intensity: 0.8 }]
						}
					})
				]
			}
		}
	);
	await render();
	const t = document.querySelector('article')!;
	expect(t.className).toContain('dashed');
	expect(t.textContent.replace(/\s+/g, ' ')).toContain('1 h 10 min');
	expect(t.textContent).toContain('85');
	expect(t.textContent).toContain('planned');
	expect(t.querySelector('svg[aria-label="Workout profile"]')).not.toBeNull();
});

test('free text without estimate', async () => {
	// spec: planner / Planned tiles / Free text without estimate
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{},
		{ 3: { workouts: [wk({ name: 'Padel', duration_s: null, load: null })] } }
	);
	await render();
	const t = document.querySelector('article')!;
	expect(t.querySelectorAll('.num')).toHaveLength(0);
	expect(t.textContent).toContain('Padel');
	expect(t.querySelector('svg[aria-label="Workout profile"]')).toBeNull();
});

test('no add in the past', async () => {
	// spec: planner / Add and edit workouts with steps / No add in the past
	await render();
	const adds = days().map((d) => d.querySelector('[aria-label="Add workout"]') !== null);
	expect(adds).toEqual([false, false, true, true, true, true, true]);
});

test('empty past week has no add controls or hint', async () => {
	// spec: planner / Empty week / Empty past week
	url.current = new URL('http://x/planner?week=2026-12-14');
	weeks['2026-12-14'] = week('2026-12-14');
	await render();
	expect(days()).toHaveLength(7);
	expect(document.querySelector('[aria-label="Add workout"]')).toBeNull();
	expect(text()).not.toContain('Add a workout');
});

test('drop on a past day is refused', async () => {
	// spec: planner / Move workouts between days / Drop on a past day refused
	layout();
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	lift(310, 60);
	ptr(window, 'pointermove', 110, 100);
	expect(days()[1].querySelector('.ph')).toBeNull();
	ptr(window, 'pointerup', 110, 100);
	await settle();
	expect(calls('PUT')).toHaveLength(0);
	expect(days()[3].querySelector('.open')).not.toBeNull();
});

test('past workout is not draggable', async () => {
	// spec: planner / Past workouts read-only / Past workout not draggable
	layout();
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{},
		{ 0: { workouts: [wk({ date: '2026-12-21', status: 'skipped' })] } }
	);
	await render();
	lift(10, 60);
	expect(document.querySelector('.float')).toBeNull();
	expect(document.querySelector('.ph')).toBeNull();
});

test('delete a past workout', async () => {
	// spec: planner / Past workouts read-only / Delete a past workout
	weeks['2026-12-21'] = week(
		'2026-12-21',
		{},
		{ 0: { workouts: [wk({ date: '2026-12-21', status: 'skipped' })] } }
	);
	await render();
	document.querySelector<HTMLElement>('.open')!.click();
	await settle();
	expect(btn('Save')).toBeUndefined();
	weeks['2026-12-21'] = week('2026-12-21');
	btn('Delete').click();
	await settle();
	btn('Confirm delete').click();
	await settle();
	expect(calls('DELETE')).toHaveLength(1);
	expect(text()).not.toContain('Easy run');
});
