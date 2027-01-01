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
import { planWeek } from '#lib/weekfix.js';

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
	feel: null,
	profile: [],
	plan_match: null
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
	const w = planWeek(monday, o);
	return { ...w, days: w.days.map((d, i) => ({ ...d, ...days[i] })) };
};

let weeks: Record<string, ReturnType<typeof week>>;
let events: object[] = [];
const TRIP = {
	id: 7,
	type: 'trip',
	name: 'Alps',
	start_date: '2026-12-24',
	end_date: '2026-12-25',
	priority: null,
	note: ''
};
let profile: object = { birth_date: null, sex: null };
let sync = { configured: true };
let pushBody: object = { push_state: 'pushed', pushed_at: '2026-12-23T10:00:00Z', failed: [] };
let pushRefusal = '';
let mounted: object[] = [];
let hold: { fail: boolean } | undefined;
let release: () => void = () => {};
const fetchMock = vi.fn((u: string, init?: RequestInit) => {
	if (hold && init?.method === 'PUT')
		return new Promise((res) => {
			release = () => res({ ok: !hold!.fail, status: hold!.fail ? 500 : 200, json: () => ({}) });
		});
	if (pushRefusal && u.includes('/push?'))
		return Promise.resolve({
			ok: false,
			status: 409,
			json: () => Promise.resolve({ detail: pushRefusal })
		});
	let body: unknown = {};
	if (u === '/api/sports') body = SPORTS;
	else if (u === '/api/athlete-profile') body = profile;
	else if (u === '/api/sync/status') body = sync;
	else if (init?.method === 'DELETE' && u.startsWith('/api/season/events/')) events = [];
	else if (u.startsWith('/api/season/events?')) body = events;
	else if (u.startsWith('/api/season/summary')) body = SUMMARY;
	else if (u.startsWith('/api/plan/weeks?')) {
		const q = new URL(u, 'http://x').searchParams;
		body = Array.from({ length: Number(q.get('count')) }, (_, i) => {
			const m = new Date(Date.parse(`${q.get('from')}T00:00:00Z`) + i * 7 * 86400000);
			const monday = m.toISOString().slice(0, 10);
			return weeks[monday] ?? week(monday);
		});
	} else if (u.startsWith('/api/plan/weeks/') && u.includes('/push')) body = pushBody;
	else if (u.startsWith('/api/plan/weeks/')) {
		const monday = u.split('/').pop()!.split('?')[0];
		body = weeks[monday] ?? week(monday);
	}
	if (body === undefined) throw new Error(`unexpected ${u}`);
	return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), init });
});

beforeEach(() => {
	hold = undefined;
	pushRefusal = '';
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(2026, 11, 23, 12));
	url.current = new URL('http://x/planner');
	weeks = {};
	events = [];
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
const days = () => [...document.querySelectorAll('.row.active section.day')];
const header = (monday: string) =>
	document.querySelector<HTMLElement>(`[data-week="${monday}"] .toggle`)!;
// happy-dom has no layout: the seven days are 100 px wide columns, tiles stack 50 px high inside.
function layout(override?: (el: Element) => Partial<DOMRect> | undefined) {
	// happy-dom rejects a cancelled animation, which a browser does not.
	Element.prototype.animate = () =>
		({ cancel() {}, finish() {}, finished: Promise.resolve() }) as never;
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const o = override?.(this);
		if (o) return o as DOMRect;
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

const rows = () =>
	[...document.querySelectorAll('.row')].map((r) => (r as HTMLElement).dataset.week);

test('opens on the current week', async () => {
	// spec: planner / Week list / Opens on the current week
	await render();
	expect(fetchMock).toHaveBeenCalledWith(
		'/api/plan/weeks?from=2026-12-21&count=6&today=2026-12-23'
	);
	expect(rows().slice(0, 3)).toEqual(['2026-12-21', '2026-12-28', '2027-01-04']);
	expect(document.querySelector('.row.active')!.getAttribute('data-week')).toBe('2026-12-21');
	expect(days()[2].getAttribute('aria-current')).toBe('date');
});

test('deep link to a week', async () => {
	// spec: planner / Week list / Deep link to a week
	url.current = new URL('http://x/planner?week=2027-01-04');
	await render();
	expect(rows()[0]).toBe('2027-01-04');
	expect(document.querySelector('.row.active')!.getAttribute('data-week')).toBe('2027-01-04');
});

test('the picked week starts the list', async () => {
	// spec: planner / Week picker / Week outside the list
	// spec: planner / Week picker / Week further down the list
	await render();
	const pickDay = async (date: string, steps: string[] = []) => {
		btn(
			[...document.querySelectorAll('button')]
				.map((b) => b.getAttribute('aria-label') ?? '')
				.find((l) => l.startsWith('Week, '))!
		).click();
		flushSync();
		for (const s of steps) {
			btn(s).click();
			flushSync();
		}
		document.querySelector<HTMLElement>(`.pop [data-date="${date}"]`)!.click();
		await settle();
	};
	await pickDay('2026-12-30');
	expect(rows()[0]).toBe('2026-12-28');
	await pickDay('2022-03-02', ['December 2026', '2022', 'Mar']);
	expect(rows()[0]).toBe('2022-02-28');
	expect(document.querySelector('.row.active')!.getAttribute('data-week')).toBe('2022-02-28');
	expect(nav.goto).toHaveBeenLastCalledWith('/planner?week=2022-02-28', {
		replaceState: true,
		reset: false
	});
	expect(new Set(rows()).size).toBe(rows().length);
});

test('the week picker offers the years from the birth date, else from 2000', async () => {
	// spec: planner / Years of the week picker / Birth date known
	// spec: planner / Years of the week picker / No birth date
	const first = async () => {
		await render();
		const label = [...document.querySelectorAll('button')]
			.map((b) => b.getAttribute('aria-label') ?? '')
			.find((l) => l.startsWith('Week, '))!;
		btn(label).click();
		flushSync();
		btn('December 2026').click();
		flushSync();
		return document.querySelector('[aria-label="Year"] button')!.textContent.trim();
	};
	profile = { birth_date: null, sex: null };
	expect(await first()).toBe('2000');
	for (const m of mounted.splice(0)) await unmount(m);
	profile = { birth_date: '1992-05-10', sex: null };
	expect(await first()).toBe('1992');
});

test('activate next week', async () => {
	// spec: planner / Active week / Activate next week
	await render();
	const before = fetchMock.mock.calls.length;
	header('2026-12-28').click();
	await settle();
	expect(document.querySelector('.row.active')!.getAttribute('data-week')).toBe('2026-12-28');
	expect(document.querySelector('[data-week="2026-12-21"]')!.classList.contains('active')).toBe(
		false
	);
	// replaceState keeps the history, reset: false keeps scroll and focus (SvelteKit's noScroll + keepFocus)
	expect(nav.goto).toHaveBeenCalledWith('/planner?week=2026-12-28', {
		replaceState: true,
		reset: false
	});
	expect(fetchMock.mock.calls.length).toBe(before);
});

test('keyboard activation of a compact header', async () => {
	// spec: planner / Active week / Keyboard (the header is a native button: Enter clicks it)
	await render();
	const h = header('2026-12-28');
	expect(h.tagName).toBe('BUTTON');
	expect(h.getAttribute('aria-expanded')).toBe('false');
	h.focus();
	h.click();
	await settle();
	expect(h.getAttribute('aria-expanded')).toBe('true');
});

test('active header pressed', async () => {
	// spec: planner / Active week / Active header pressed
	await render();
	header('2026-12-21').click();
	await settle();
	expect(nav.goto).not.toHaveBeenCalled();
	expect(document.querySelector('.row.active')!.getAttribute('data-week')).toBe('2026-12-21');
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
	expect(a.querySelector('.linked')!.textContent).toContain('Easy run');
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
	expect(days()[0].querySelector('.linked')).toBeNull();
});

test('add a workout reloads the week', async () => {
	// spec: workout-editor / Add and edit workouts with steps / Add a workout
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
	expect(text()).toMatch(/60 min 42/);
});

test('spec: workout-editor / Add and edit workouts with steps / Estimate block reserved', async () => {
	await render();
	btn('Add workout').click();
	await settle();
	const est = document.querySelector('form .estimate')!;
	expect(est.textContent).toMatch(/–[\s\S]*Duration[\s\S]*–[\s\S]*Load/);
});

test('delete a workout removes it from the day', async () => {
	// spec: workout-editor / Add and edit workouts with steps / Delete a workout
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

const dateOf = (d: string) => document.querySelector(`.row.active [data-date="${d}"]`)!;

test('a drop is placed in the target day before the request resolves', async () => {
	// spec: planner / Move workouts between days (on release the tile settles there)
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
	// spec: planner / Move workouts between days (on release the tile settles there)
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

test('a failed move is rolled back after the week changed', async () => {
	// spec: planner / Move workouts between days (on release the tile settles there)
	layout();
	hold = { fail: true };
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	lift(310, 60);
	ptr(window, 'pointermove', 510, 100);
	ptr(window, 'pointerup', 510, 100);
	await settle();
	header('2026-12-28').click();
	await settle();
	release();
	await settle();
	// the failed move is rolled back in its own (now compact) week
	expect(
		document.querySelector(
			'[data-week="2026-12-21"] [data-date="2026-12-24"] [aria-label="Easy run"]'
		)
	).not.toBeNull();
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
	document.querySelector<HTMLElement>('.pop [data-date="2026-12-29"]')!.click();
	weeks['2026-12-21'] = week('2026-12-21');
	weeks['2026-12-28'] = week('2026-12-28', {}, { 1: { workouts: [wk({ date: '2026-12-29' })] } });
	document.querySelector('form')!.requestSubmit();
	await settle();
	expect(
		(JSON.parse((calls('PUT')[0][1] as RequestInit).body as string) as { date: string }).date
	).toBe('2026-12-29');
	expect(days().some((d) => d.textContent.includes('Easy run'))).toBe(false);
	expect(document.querySelector('[data-week="2026-12-28"] [aria-label="Easy run"]')).not.toBeNull();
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
	expect(calls('POST')[0][0]).toBe('/api/plan/weeks/2026-12-21/push?today=2026-12-23');
	expect(document.querySelector('.head.active .chip')!.textContent).toBe('Pushed');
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

test('push refused in development is explained', async () => {
	// spec: plan-push / Push only in production / Push from a development instance
	pushRefusal = 'Pushing works only in production';
	weeks['2026-12-21'] = week('2026-12-21', { push_state: 'not_pushed' });
	await render();
	btn('Push').click();
	await settle();
	expect(document.querySelector('[role=alert]')!.textContent).toContain(pushRefusal);
	expect(text()).toContain('Not pushed');
});

test('sync not configured disables push and links to settings', async () => {
	// spec: planner / Push from the Planner / Sync not configured
	sync = { configured: false };
	await render();
	expect(btn('Push').disabled).toBe(true);
	expect(document.querySelector('a[href="/settings"]')).not.toBeNull();
});

test('nothing planned shows seven empty days and no hint', async () => {
	// spec: planner / Empty week / Nothing planned
	await render();
	expect(days()).toHaveLength(7);
	expect(text()).not.toContain('Nothing planned');
});

test('spec: planner / Push from the Planner / Push is disabled when there is nothing to push', async () => {
	await render();
	expect(btn('Push').disabled).toBe(true);
});

test('spec: planner / Push from the Planner / Push shows a busy state while the request runs', async () => {
	weeks['2026-12-21'] = week('2026-12-21', { push_state: 'not_pushed' });
	await render();
	btn('Push').click();
	flushSync();
	expect(btn('Pushing...').disabled).toBe(true);
	await settle();
	expect(btn('Push').disabled).toBe(false);
});

test('push is primary, add is ghost', async () => {
	// spec: app-shell / Shared buttons / Same look on every screen
	await render();
	expect(btn('Push').dataset.variant).toBe('primary');
	expect(btn('Add workout').dataset.variant).toBe('ghost');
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
	expect(t.textContent.replace(/\s+/g, ' ')).toContain('70 min');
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
	// spec: workout-editor / Add and edit workouts with steps / No add in the past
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
	// spec: workout-editor / Past workouts read-only / Past workout not draggable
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
	// spec: workout-editor / Past workouts read-only / Delete a past workout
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

test('drop on another week refused', async () => {
	// spec: planner / Move workouts between days / Drop on another week refused
	// The compact week's Saturday sits under the pointer, the active week's days do not.
	layout((el) =>
		el.matches('section.day')
			? el.closest('.row.active')
				? { left: -900, right: -800, top: 0, bottom: 400, width: 100, height: 400 }
				: { left: 0, right: 1000, top: 0, bottom: 400, width: 1000, height: 400 }
			: undefined
	);
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	lift(310, 60);
	ptr(window, 'pointermove', 510, 100);
	expect(dateOf('2026-12-26').querySelector('.ph')).toBeNull();
	expect(document.querySelector('[data-week="2026-12-28"] .ph')).toBeNull();
	ptr(window, 'pointerup', 510, 100);
	await settle();
	expect(calls('PUT')).toHaveLength(0);
	expect(dateOf('2026-12-24').querySelector('.open')).not.toBeNull();
});

test('no add in compact weeks', async () => {
	// spec: workout-editor / Add and edit workouts with steps / No add in compact weeks
	await render();
	const next = document.querySelector('[data-week="2026-12-28"]')!;
	expect(next.classList.contains('active')).toBe(false);
	expect(next.querySelector('[aria-label="Add workout"]')).toBeNull();
});

test('the later weeks are refetched after a save', async () => {
	// spec: planner / Move workouts between days (design D9: a save changes the later projection)
	await render();
	btn('Add workout').click();
	await settle();
	const before = fetchMock.mock.calls.length;
	const name = document.querySelector<HTMLInputElement>('form input:not([type])')!;
	name.value = 'Threshold';
	name.dispatchEvent(new Event('input', { bubbles: true }));
	document.querySelector('form')!.requestSubmit();
	await settle();
	const urls = fetchMock.mock.calls.slice(before).map((c) => c[0]);
	expect(urls).toContain('/api/plan/weeks/2026-12-21?today=2026-12-23');
	expect(urls).toContain('/api/plan/weeks?from=2026-12-28&count=5&today=2026-12-23');
});

const observers: ((e: { isIntersecting: boolean }[]) => void)[] = [];
function stubObserver() {
	observers.length = 0;
	vi.stubGlobal(
		'IntersectionObserver',
		class {
			constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
				observers.push(cb);
			}
			observe() {}
			disconnect() {}
		}
	);
}

test('a week picked while more weeks load still loads on', async () => {
	// spec: planner / Week picker / Week outside the list (edge: an answer for the former list is pending)
	stubObserver();
	await render();
	fetchMock.mockImplementationOnce(() => new Promise(() => {}));
	observers.at(-1)!([{ isIntersecting: true }]);
	btn(
		[...document.querySelectorAll('button')]
			.map((b) => b.getAttribute('aria-label') ?? '')
			.find((l) => l.startsWith('Week, '))!
	).click();
	flushSync();
	document.querySelector<HTMLElement>('.pop [data-date="2026-12-02"]')!.click();
	await settle();
	expect(rows()).toHaveLength(6);
	observers.at(-1)!([{ isIntersecting: true }]);
	await settle();
	expect(rows()).toHaveLength(10);
	expect(rows()[0]).toBe('2026-11-30');
});

test('scroll down adds the next four weeks once', async () => {
	// spec: planner / Loading weeks / Scroll down
	stubObserver();
	await render();
	expect(rows()).toHaveLength(6);
	const fire = observers.at(-1)!;
	fire([{ isIntersecting: true }]);
	fire([{ isIntersecting: true }]);
	await settle();
	expect(rows()).toHaveLength(10);
	expect(rows()[6]).toBe('2027-02-01');
	const asked = fetchMock.mock.calls.filter((c) => c[0].includes('from=2027-02-01'));
	expect(asked).toHaveLength(1);
	expect(asked[0][0]).toContain('count=4');
});

// The first week row sits at `top` before the insert and at `after` once the weeks are above it.
function rowTop(before: number, after: number) {
	let n = 0;
	return vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
		this: Element
	) {
		const first = this.getAttribute('data-week') === '2026-12-21';
		return { top: first ? (n++ ? after : before) : 0 } as DOMRect;
	});
}

test('load earlier weeks inserts four weeks and keeps the first row in place', async () => {
	// spec: planner / Loading weeks / Load earlier weeks
	await render();
	const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
	rowTop(100, 500);
	btn('Load earlier weeks').click();
	await settle();
	expect(fetchMock).toHaveBeenCalledWith(
		'/api/plan/weeks?from=2026-11-23&count=4&today=2026-12-23'
	);
	expect(rows().slice(0, 5)).toEqual([
		'2026-11-23',
		'2026-11-30',
		'2026-12-07',
		'2026-12-14',
		'2026-12-21'
	]);
	expect(scroll).toHaveBeenCalledTimes(1);
	expect(scroll).toHaveBeenCalledWith(0, 400);
});

test('edit and delete an event removes its ribbon', async () => {
	// spec: planner / Adding and editing events / Edit and delete
	events = [TRIP];
	await render();
	expect(document.querySelectorAll('.ribbon')).toHaveLength(1);
	document.querySelector<HTMLElement>('.ribbon')!.click();
	await settle();
	btn('Delete').click();
	await settle();
	btn('Confirm delete').click();
	await settle();
	expect(calls('DELETE')[0][0]).toBe('/api/season/events/7');
	// D7: the loaded range and the summary are fetched again
	expect(fetchMock.mock.calls.filter((c) => c[0].startsWith('/api/season/events?'))).toHaveLength(
		2
	);
	expect(document.querySelectorAll('.ribbon')).toHaveLength(0);
	expect(document.querySelectorAll('.rname')).toHaveLength(0);
});

test('summary bar sits above load earlier weeks and the week list', async () => {
	// spec: planner / Planner sections / Desktop sections, Phone sections (DOM order)
	await render();
	const [bar, earlier, list] = [
		document.querySelector('.summary')!,
		btn('Load earlier weeks'),
		document.querySelector('.list')!
	];
	const before = (a: Element, b: Element) =>
		!!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
	expect(before(bar, earlier)).toBe(true);
	expect(before(earlier, list)).toBe(true);
});

test('the title matches the other screens and the summary sits beside it', async () => {
	// spec: season-plan / Season summary (badge widgets beside the title)
	await render();
	const h = document.querySelector('header')!;
	expect(h.querySelector('h1')!.textContent).toBe('Planner');
	expect(h.querySelector('[aria-label="Season summary"]')).not.toBeNull();
	expect(text()).not.toContain('Add a race');
});

test('a save in a compact earlier week refetches that week', async () => {
	// spec: planner / Move workouts between days / Change the date in the form (design D9: the edited week too)
	url.current = new URL('http://x/planner?week=2026-12-28');
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
	btn('Load earlier weeks').click();
	await settle();
	document.querySelector<HTMLElement>('[data-week="2026-12-21"] .ct.planned')!.click();
	await settle();
	weeks['2026-12-21'] = week('2026-12-21');
	const before = fetchMock.mock.calls.length;
	document.querySelector('form')!.requestSubmit();
	await settle();
	const urls = fetchMock.mock.calls.slice(before).map((c) => c[0]);
	expect(urls).toContain('/api/plan/weeks/2026-12-21?today=2026-12-23');
	expect(document.querySelector('[data-week="2026-12-21"] [aria-label="Easy run"]')).toBeNull();
});

test('planner loading shows day tiles for the active week and compact rows', async () => {
	// spec: app-shell / Skeleton placeholders / Planner loading
	mounted.push(mount(Page, { target: document.body }));
	flushSync();
	const placeholders = [...document.querySelectorAll('.row[aria-busy=true]')];
	expect(placeholders).toHaveLength(4);
	expect(placeholders.map((p) => p.classList.contains('active'))).toEqual([
		true,
		false,
		false,
		false
	]);
	expect(document.querySelector('[data-week]')).toBeNull();
	await settle();
	expect(document.querySelector('.skeleton')).toBeNull();
	expect(rows()).toHaveLength(6);
});

test('phone and desktop placeholder: the grid of a week, under the same controls', () => {
	// spec: planner / Planner placeholder / Desktop placeholder, Phone placeholder (measured in group 7)
	mounted.push(mount(Page, { target: document.body }));
	flushSync();
	for (const p of document.querySelectorAll('.row[aria-busy=true]')) {
		expect(p.querySelector(':scope > .head .skeleton')).not.toBeNull();
		expect(p.querySelectorAll(':scope > .days > .day')).toHaveLength(7);
	}
	expect(btn('Load earlier weeks').disabled).toBe(true);
	expect(document.querySelector('header [aria-busy=true]')).not.toBeNull(); // the summary bar
});

test('earlier weeks load without placeholders above and a busy button', async () => {
	// spec: planner / Loading weeks / Load earlier weeks (no placeholder rows, busy button)
	await render();
	vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
	rowTop(100, 500);
	let release!: () => void;
	fetchMock.mockImplementationOnce(
		(u: string) =>
			new Promise((res) => (release = () => res(fetchMock.getMockImplementation()!(u))))
	);
	btn('Load earlier weeks').click();
	flushSync();
	expect(document.querySelector('.skeleton')).toBeNull();
	expect(btn('Load earlier weeks').disabled).toBe(true);
	expect(rows()).toHaveLength(6);
	release();
	await settle();
	expect(rows()).toHaveLength(10);
	expect(btn('Load earlier weeks').disabled).toBe(false);
});

// Coming back to the window; faked timers skip the merge delay of onReturn.
const tock = async () => {
	await vi.advanceTimersByTimeAsync(100);
	flushSync();
};
const comeBack = async () => {
	vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
	window.dispatchEvent(new Event('focus'));
	await tock();
};
const planCalls = () =>
	fetchMock.mock.calls.map((c) => c[0]).filter((u) => u.startsWith('/api/plan/weeks'));
const planned = () => ({
	'2026-12-28': week('2026-12-28', {}, { 0: { workouts: [wk({ date: '2026-12-28' })] } })
});
// The workout in the week of Dec 28: a labelled tile while compact, its name while active.
const inNextWeek = () => {
	const row = document.querySelector('[data-week="2026-12-28"]')!;
	return !!row.querySelector('[aria-label="Easy run"]') || row.textContent.includes('Easy run');
};

test('Week planned by Claude', async () => {
	// spec: planner / Planner refresh on return / Week planned by Claude
	await render();
	header('2026-12-28').click();
	await settle();
	expect(inNextWeek()).toBe(false);
	weeks = planned();
	const scroll = vi.spyOn(window, 'scrollBy');
	fetchMock.mockClear();
	await comeBack();
	expect(inNextWeek()).toBe(true);
	expect(document.querySelector('.row.active')!.getAttribute('data-week')).toBe('2026-12-28');
	expect(document.querySelector('.skeleton')).toBeNull();
	expect(scroll).not.toHaveBeenCalled();
	// every loaded week is read again, with events and the season summary
	expect(planCalls()).toEqual([
		'/api/plan/weeks/2026-12-21?today=2026-12-23',
		'/api/plan/weeks?from=2026-12-28&count=5&today=2026-12-23'
	]);
	expect(fetchMock.mock.calls.some((c) => c[0].startsWith('/api/season/events?'))).toBe(true);
	expect(fetchMock.mock.calls.some((c) => c[0].startsWith('/api/season/summary'))).toBe(true);
});

test('Dialog open', async () => {
	// spec: planner / Planner refresh on return / Dialog open
	await render();
	btn('Add workout').click();
	flushSync();
	const name = document.querySelector<HTMLInputElement>('form input:not([type])')!;
	name.value = 'Typed by me';
	name.dispatchEvent(new Event('input', { bubbles: true }));
	weeks = planned();
	fetchMock.mockClear();
	await comeBack();
	expect(planCalls()).toEqual([]);
	expect(name.value).toBe('Typed by me');
	btn('Cancel').click();
	await tock();
	expect(document.querySelector('dialog')).toBeNull();
	expect(inNextWeek()).toBe(true);
});

test('a return during a drag refreshes after the drop is saved', async () => {
	// spec: planner / Planner refresh on return (waits while a workout is being dragged)
	layout();
	hold = { fail: false };
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	lift(310, 60);
	ptr(window, 'pointermove', 510, 100);
	fetchMock.mockClear();
	await comeBack();
	expect(planCalls()).toEqual([]);
	ptr(window, 'pointerup', 510, 100);
	await tock();
	// still held while saving, so the tile does not jump back to its old day
	expect(planCalls()).toEqual([]);
	expect(dateOf('2026-12-26').querySelector('.open')).not.toBeNull();
	release();
	await tock();
	expect(planCalls()).toContain('/api/plan/weeks/2026-12-21?today=2026-12-23');
});

test('Refresh fails', async () => {
	// spec: planner / Planner refresh on return / Refresh fails
	weeks = planned();
	await render();
	fetchMock.mockImplementationOnce(() => Promise.reject(new Error('down')));
	await comeBack();
	expect(inNextWeek()).toBe(true);
	expect(text()).toContain('Could not load the week');
});

test('the event dialog holds the refresh back as well', async () => {
	// spec: planner / Planner refresh on return / Dialog open (event dialog)
	await render();
	btn('Add event 2026-12-23').click();
	flushSync();
	expect(document.querySelector('dialog')).not.toBeNull();
	fetchMock.mockClear();
	await comeBack();
	expect(planCalls()).toEqual([]);
	btn('Cancel').click();
	await tock();
	expect(planCalls()).toHaveLength(2);
});

test('a return during a cancelled drag refreshes once, after it', async () => {
	// spec: planner / Planner refresh on return (waits while a workout is being dragged)
	layout();
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	lift(310, 60);
	fetchMock.mockClear();
	await comeBack();
	await comeBack();
	expect(planCalls()).toEqual([]);
	window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
	await tock();
	expect(planCalls()).toHaveLength(2); // the first week, then the rest
});

test('a failed move stays reported when a held refresh runs after it', async () => {
	// spec: planner / Planner refresh on return (the held refresh runs after the save)
	layout();
	hold = { fail: true };
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	lift(310, 60);
	ptr(window, 'pointermove', 510, 100);
	await comeBack();
	ptr(window, 'pointerup', 510, 100);
	await tock();
	fetchMock.mockClear();
	release();
	await tock();
	expect(planCalls()).toHaveLength(2);
	expect(text()).toContain('Could not move the workout');
});

test('a refresh answer older than a drop does not move the tile back', async () => {
	// spec: planner / Planner refresh on return (the stored state, not an outdated one)
	layout();
	hold = { fail: false };
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	const answer = fetchMock.getMockImplementation()!;
	let late: () => void = () => {};
	fetchMock.mockImplementationOnce(answer).mockImplementationOnce((u, init) => {
		const old = answer(u, init); // as stored when asked
		return new Promise((res) => (late = () => res(old)));
	});
	await comeBack();
	lift(310, 60);
	ptr(window, 'pointermove', 510, 100);
	ptr(window, 'pointerup', 510, 100);
	await tock();
	late();
	await tock(); // the save is still in flight
	expect(dateOf('2026-12-26').querySelector('.open')).not.toBeNull();
	release();
	await tock();
});

test('a picker open on return stays open and still saves', async () => {
	// spec: planner / Planner refresh on return (in place)
	await render();
	document.querySelector<HTMLElement>('.row.active [aria-label="Focus week 51"]')!.click();
	await settle();
	const listbox = () => document.querySelector('[role=listbox]');
	const focused = document.activeElement;
	expect(listbox()).not.toBeNull();
	await comeBack();
	expect(listbox()).not.toBeNull();
	expect(document.activeElement).toBe(focused); // the refresh takes no focus
	[...listbox()!.querySelectorAll<HTMLElement>('[role=option]')]
		.find((o) => o.textContent.trim() === 'Build')!
		.click();
	await tock();
	expect(calls('PUT').map((c) => c[0])).toEqual(['/api/season/weeks/2026-12-21']);
});

test('leaving the Planner stops the refresh on return', async () => {
	// spec: planner / Planner refresh on return (only the Planner's window)
	await render();
	await unmount(mounted.pop()!);
	fetchMock.mockClear();
	await comeBack();
	expect(fetchMock).not.toHaveBeenCalled();
});

test('a focus save during a return refresh is not undone by the older answer', async () => {
	// spec: planner / Planner refresh on return (the stored state, not an outdated one)
	const stored = (focus: string) => week('2026-12-21', { plan: { focus, target_time_s: null } });
	weeks['2026-12-21'] = stored('Base');
	await render();
	const answer = fetchMock.getMockImplementation()!;
	let late: () => void = () => {};
	// the second read holds the active week; the first is the week before
	fetchMock.mockImplementationOnce(answer).mockImplementationOnce((u, init) => {
		weeks['2026-12-21'] = stored('Base'); // a new object, as a real answer is
		const old = answer(u, init); // as stored when asked
		return new Promise((res) => (late = () => res(old)));
	});
	await comeBack();
	const focus = () => document.querySelector('.row.active [aria-label="Focus week 51"]')!;
	(focus() as HTMLElement).click();
	flushSync();
	weeks['2026-12-21'] = stored('Build');
	[...document.querySelectorAll<HTMLElement>('[role=option]')]
		.find((o) => o.textContent.trim() === 'Build')!
		.click();
	await tock();
	fetchMock.mockClear();
	late();
	await tock();
	expect(focus().textContent.trim()).toBe('Build');
});

// The second plan read (the one holding the active week) answers late, with what was stored then.
const holdRefresh = () => {
	const answer = fetchMock.getMockImplementation()!;
	let late: () => void = () => {};
	fetchMock.mockImplementationOnce(answer).mockImplementationOnce((u, init) => {
		const old = answer(u, init);
		return new Promise((res) => (late = () => res(old)));
	});
	return () => late();
};

const saveNewWorkout = async () => {
	btn('Add workout').click();
	flushSync();
	const name = document.querySelector<HTMLInputElement>('form input:not([type])')!;
	name.value = 'New';
	name.dispatchEvent(new Event('input', { bubbles: true }));
	btn('Save').click();
	await tock();
	expect(calls('POST')).toHaveLength(1);
};

test.each([
	['a form save', saveNewWorkout],
	['a push', () => Promise.resolve(btn('Push').click())]
])('%s during a return refresh is not undone by the older answer', async (_, write) => {
	// spec: planner / Planner refresh on return (the stored state, not an outdated one)
	weeks['2026-12-21'] = week('2026-12-21', { push_state: 'not_pushed' });
	await render();
	const late = holdRefresh();
	await comeBack();
	weeks['2026-12-21'] = week('2026-12-21', { push_state: 'pushed' });
	await write();
	await tock();
	late();
	await tock();
	expect(document.querySelector('.head.active .chip')!.textContent).toBe('Pushed');
});

test('weeks loading while a workout is moved do not keep the state from before it', async () => {
	// spec: planner / Planner refresh on return (the stored state, not an outdated one)
	layout();
	stubObserver();
	weeks['2026-12-21'] = week('2026-12-21', {}, { 3: { workouts: [wk()] } });
	await render();
	const answer = fetchMock.getMockImplementation()!;
	let late: () => void = () => {};
	fetchMock.mockImplementationOnce((u, init) => {
		const old = answer(u, init); // asked before the move
		return new Promise((res) => (late = () => res(old)));
	});
	observers.at(-1)!([{ isIntersecting: true }]);
	lift(310, 60);
	ptr(window, 'pointermove', 510, 100);
	ptr(window, 'pointerup', 510, 100);
	// the move changes the projection of the weeks still loading
	const days = week('2026-12-21').days.map((_, i) => [i, { ctl: 77 }]);
	weeks['2027-01-25'] = week('2027-01-25', {}, Object.fromEntries(days) as Record<number, object>);
	await tock();
	expect(calls('PUT')).toHaveLength(1);
	late();
	await tock();
	expect(document.querySelector('[data-week="2027-01-25"]')!.textContent).toContain('77');
});

const failOn = (prefix: string) => {
	const base = fetchMock.getMockImplementation()!;
	vi.stubGlobal(
		'fetch',
		vi.fn((u: string, init?: RequestInit) =>
			u.startsWith(prefix) ? Promise.reject(new Error('boom')) : base(u, init)
		)
	);
};

test('a failed first load leaves no placeholder and no "Load earlier weeks"', async () => {
	// spec: planner / Planner placeholder (edge: failed load)
	failOn('/api/plan/weeks?');
	await render();
	expect(text()).toContain('Could not load the week');
	expect(document.querySelector('[aria-busy=true]')).toBeNull();
	expect(btn('Load earlier weeks')).toBeUndefined();
});

test('a failed season summary leaves no placeholder once the weeks are in', async () => {
	// spec: planner / Planner placeholder (edge: the summary fails before the weeks arrive)
	failOn('/api/season/summary');
	await render();
	await settle();
	expect(rows()).toHaveLength(6);
	expect(document.querySelector('header [aria-busy=true]')).toBeNull();
	expect(document.body.textContent).toContain('Could not load the season summary');
});

test('later weeks load behind compact placeholders', async () => {
	// spec: app-shell / Skeleton placeholders (edge: scroll to the end of the Planner)
	stubObserver();
	await render();
	observers.at(-1)!([{ isIntersecting: true }]);
	flushSync();
	const busy = [...document.querySelectorAll('.row[aria-busy=true]')];
	expect(busy).toHaveLength(4);
	expect(busy.some((p) => p.classList.contains('active'))).toBe(false);
	await settle();
	expect(document.querySelector('.row[aria-busy=true]')).toBeNull();
});
// manual: planner / Planner header layout / Header on a desktop (measured in a browser)
// manual: planner / Planner header layout / Header on a phone (measured in a browser)
