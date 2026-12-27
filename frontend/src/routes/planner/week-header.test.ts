import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import WeekHeader from '#lib/WeekHeader.svelte';
import { planWeek } from '#lib/weekfix.js';
import type { PlanWeek } from '#lib/api.js';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<unknown>>(() =>
	Promise.resolve({ ok: true, status: 204, json: () => Promise.resolve({}) })
);
const onactivate = vi.fn();
const onchanged = vi.fn();
let m: object | undefined;
const CURRENT = '2026-12-21';

const show = (week: PlanWeek, active = false) => {
	m = mount(WeekHeader as never, {
		target: document.body,
		props: { week, active, current: CURRENT, onactivate, onchanged }
	});
	flushSync();
};
const text = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim();
const more = () => document.querySelector('.more')!;
const tick = async () => {
	for (let i = 0; i < 20; i++) await Promise.resolve();
	flushSync();
};
const key = (el: Element, k: string) =>
	el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
const pick = (label: string, option: string) => {
	document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click();
	flushSync();
	[...document.querySelectorAll<HTMLElement>('[role=option]')]
		.find((o) => text(o) === option)!
		.click();
	flushSync();
};
const body = () => JSON.parse(fetchMock.mock.calls[0][1]!.body as string) as unknown;

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
	if (m) void unmount(m);
	m = undefined;
	document.body.innerHTML = '';
	vi.clearAllMocks();
});

const RIDE = { family: 'ride', done_s: 4860, distance_m: 21000, load: 50, planned_s: 0 };
const RUN = { family: 'run', done_s: 1860, distance_m: 3600, load: 15, planned_s: 0 };

test('spec: planner / Week summary and projected form / Summary shown', () => {
	show(
		planWeek('2026-12-21', {
			planned: { moving_time_s: 9000, load: 120 },
			done: { moving_time_s: 5100, load: 65, distance_m: null }
		}),
		true
	);
	const t = text(document.querySelector('.toggle')!);
	expect(t).toContain('1 h 25 min 65 / 120');
	expect(more().querySelector('.track')!.getAttribute('aria-label')).toBe(
		'1 h 25 min done · 2 h 30 min planned'
	);
	expect(document.querySelector('progress')).toBeNull();
	expect(document.querySelector('button')!.getAttribute('aria-expanded')).toBe('true');
});

test('spec: planner / Week summary and projected form / Projected end of week', () => {
	const w = planWeek('2026-12-21');
	w.days[6] = { ...w.days[6], ctl: 51.4, atl: 58.2, tsb: -6.8, projected: true };
	show(w, true);
	const end = more().querySelector('.end')!;
	expect(text(end)).toBe('Fitness 51 Fatigue 58 Form -7');
	expect(end.querySelectorAll('.stat')).toHaveLength(3);
	expect(end.classList.contains('projected')).toBe(true);
});

test('spec: planner / Week summary and projected form / Sport rows', () => {
	show(planWeek('2026-12-21', { sports: [RIDE, RUN] }), true);
	const rows = [...more().querySelectorAll('li')].map(text);
	expect(rows).toEqual(['1 h 21 min 21.0 km 50', '31 min 3.6 km 15']);
	expect(more().querySelector('li[aria-label="ride"]')).not.toBeNull();
});

test('spec: planner / Compact week header / Past compact header', () => {
	show(
		planWeek('2026-12-14', {
			done: { moving_time_s: 16140, load: 162, distance_m: 67000 },
			sports: [
				{ ...RIDE, done_s: 10440 },
				{ ...RUN, done_s: 5700 }
			]
		})
	);
	const toggle = document.querySelector('button')!;
	const t = text(toggle);
	expect(t).toContain('W51');
	expect(t).toContain('14–20 Dec');
	expect(t).toContain('4 h 29 min 67.0 km 162');
	const parts = [...toggle.querySelectorAll<HTMLElement>('.split > span')];
	expect(Number(parts[0].style.flexGrow)).toBeCloseTo(10440 / 16140, 4);
	expect(toggle.getAttribute('aria-expanded')).toBe('false');
});

test('spec: planner / Compact week header / Future compact header', () => {
	show(
		planWeek('2027-01-04', {
			number: 2,
			plan: { focus: 'base', target_time_s: null },
			planned: { moving_time_s: 14400, load: 180 }
		})
	);
	expect(text(document.querySelector('.toggle')!)).toContain('4 h 0 min 180');
	expect(text(document.querySelector('.title .focus')!)).toBe('base');
});

test('spec: planner / Compact week header / Header totals', () => {
	show(planWeek('2026-12-14', { done: { moving_time_s: 3600, load: 40, distance_m: null } }));
	expect(text(document.querySelector('.totals')!)).toBe('1 h 0 min 40');
	expect(document.querySelector('.totals .ld')!.textContent).toBe('40');
});

test('spec: planner / Compact week header / Header totals (with a plan)', () => {
	const done = { moving_time_s: 3600, load: 40, distance_m: null };
	show(planWeek('2026-12-14', { done, planned: { moving_time_s: 7200, load: 55 } }));
	expect(text(document.querySelector('.totals .ld')!)).toBe('40 / 55');
	void unmount(m!);
	show(planWeek('2026-12-28', { planned: { moving_time_s: 7200, load: 55 } }));
	expect(document.querySelector('.totals .ld')!.textContent).toBe('55');
});

test('spec: planner / Week plan in the week header / Target in 30-minute steps (keyboard)', async () => {
	show(target(2, 0), true);
	const minus = document.querySelector<HTMLButtonElement>('[aria-label="Less time"]')!;
	minus.focus();
	minus.click();
	await tick();
	expect(body()).toEqual({ focus: '', target_time_s: 5400 });
});

test.each([
	['not_pushed', 1],
	['pushed', 0],
	['empty', 0]
] as const)('spec: planner / Compact week header / Not pushed marker (%s)', (state, n) => {
	show(planWeek('2027-01-04', { push_state: state }));
	expect(document.querySelectorAll('[aria-label="Not pushed"]')).toHaveLength(n);
});

test('pressing the header activates the week', () => {
	show(planWeek('2027-01-04'));
	document.querySelector<HTMLButtonElement>('.toggle')!.click();
	expect(onactivate).toHaveBeenCalledOnce();
});

test('spec: planner / Week plan in the week header / Edit the focus (pick a focus saves it)', async () => {
	show(planWeek('2026-12-21'), true);
	pick('Focus week 51', 'Base');
	await tick();
	expect(fetchMock.mock.calls[0][0]).toBe('/api/season/weeks/2026-12-21');
	expect(fetchMock.mock.calls[0][1]!.method).toBe('PUT');
	expect(body()).toEqual({ focus: 'Base', target_time_s: null });
	expect(onchanged).toHaveBeenCalled();
	expect(document.querySelector('[role=listbox]')).toBeNull();
	expect(text(document.querySelector('button[aria-label="Focus week 51"]')!)).toBe('Base');
});

test('spec: planner / Week plan in the week header / Clear the focus', async () => {
	show(planWeek('2026-12-21', { plan: { focus: 'Peak', target_time_s: 7200 } }), true);
	pick('Focus week 51', 'None');
	await tick();
	expect(body()).toEqual({ focus: '', target_time_s: 7200 });
});

test('spec: planner / Week plan in the week header / Cancel an edit (Escape closes the picker without saving)', async () => {
	show(planWeek('2026-12-21', { plan: { focus: 'Peak', target_time_s: null } }), true);
	document.querySelector<HTMLButtonElement>('button[aria-label="Focus week 51"]')!.click();
	flushSync();
	key(document.querySelector('[role=option]')!, 'Escape');
	await tick();
	expect(document.querySelector('[role=listbox]')).toBeNull();
	expect(fetchMock).not.toHaveBeenCalled();
	expect(text(more())).toContain('Peak');
});

const press = (label: string) => {
	document.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click();
	flushSync();
};
const target = (h: number, m: number) =>
	planWeek('2026-12-21', { plan: { focus: '', target_time_s: h * 3600 + m * 60 || null } });

test('spec: planner / Week plan in the week header / Target in 30-minute steps', async () => {
	show(target(5, 0), true);
	press('More time');
	await tick();
	expect(body()).toEqual({ focus: '', target_time_s: 19800 });
	fetchMock.mockClear();
	press('More time');
	await tick();
	expect(body()).toEqual({ focus: '', target_time_s: 21600 });
	expect(text(document.querySelector('[role=group][aria-label="Target week 51"] output')!)).toBe(
		'6 h'
	);
	expect(document.querySelector('[aria-label="Minutes"]')).toBeNull();
});

test('spec: planner / Week plan in the week header / Clear and bounds', async () => {
	show(target(0, 0), true);
	expect(document.querySelector<HTMLButtonElement>('[aria-label="Less time"]')!.disabled).toBe(
		true
	);
	expect(text(document.querySelector('[aria-label="Target week 51"] output')!)).toBe('Not set');
	press('No target');
	await tick();
	expect(fetchMock).not.toHaveBeenCalled();
	void unmount(m!);
	show(target(20, 0), true);
	expect(document.querySelector<HTMLButtonElement>('[aria-label="More time"]')!.disabled).toBe(
		true
	);
	press('No target');
	await tick();
	expect(body()).toEqual({ focus: '', target_time_s: null });
});

test('spec: planner / Focus chip / Focus chip colour', () => {
	for (const active of [false, true]) {
		show(planWeek('2026-12-21', { plan: { focus: 'Peak', target_time_s: null } }), active);
		expect(document.querySelector<HTMLElement>('.title .focus')!.style.color).toContain(
			'--focus-peak'
		);
		void unmount(m!);
	}
	show(planWeek('2026-12-21', { plan: { focus: 'Camp week', target_time_s: null } }));
	expect(document.querySelector('.title .focus')!.getAttribute('style')).toContain('--muted');
});

test('spec: planner / Week plan in the week header / Stored focus outside the list', () => {
	show(planWeek('2026-12-21', { plan: { focus: 'Camp week', target_time_s: null } }), true);
	expect(text(document.querySelector('button[aria-label="Focus week 51"]')!)).toBe('Camp week');
	document.querySelector<HTMLButtonElement>('button[aria-label="Focus week 51"]')!.click();
	flushSync();
	expect([...document.querySelectorAll('[role=option]')].map(text).at(-1)).toBe('Camp week');
});

test('spec: planner / Week plan in the week header / Picker options', () => {
	show(planWeek('2026-12-21'), true);
	document.querySelector<HTMLButtonElement>('button[aria-label="Focus week 51"]')!.click();
	flushSync();
	expect([...document.querySelectorAll('[role=option]')].map(text)).toEqual([
		'None',
		'Base',
		'Build',
		'Peak',
		'Taper',
		'Race',
		'Recovery',
		'Transition'
	]);
});

test('the week plan has no note field', () => {
	// spec: planner / Week plan in the week header (no note field)
	show(planWeek('2026-12-21'), true);
	expect(text(more())).not.toContain('Note');
});

test('spec: planner / Week summary and projected form / Time bar', () => {
	show(
		planWeek('2026-12-21', {
			plan: { focus: '', target_time_s: 18000 },
			planned: { moving_time_s: 10800, load: 0 },
			done: { moving_time_s: 3600, load: 0, distance_m: null }
		}),
		true
	);
	expect(more().querySelector<HTMLElement>('.tp')!.style.width).toBe('60%');
	expect(more().querySelector<HTMLElement>('.td')!.style.width).toBe('20%');
	expect(more().querySelector('.tv')).toBeNull();
	const track = more().querySelector('.track')!;
	for (const v of [track.getAttribute('aria-label'), track.getAttribute('title')])
		expect(v).toBe('1 h 0 min done · 3 h 0 min planned · 5 h target');
	expect(more().querySelectorAll('progress')).toHaveLength(0);
});

test('spec: planner / Week summary and projected form / Active header order', () => {
	show(planWeek('2026-12-21', { sports: [RIDE] }), true);
	const order = ['.totals', '.split', '.sports', '.end', '.time', '.plan', '.pushrow'].map((q) =>
		document.querySelector(q)!
	);
	order.forEach((el, i) => {
		if (i)
			expect(order[i - 1].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(4);
	});
	expect(document.querySelector('.line')).toBeNull();
});

test('Switching animation: aria-expanded and the active class move together', () => {
	/** spec: planner / Switching animation */
	show(planWeek('2026-12-14'), false);
	const head = document.querySelector('.head')!;
	const toggle = document.querySelector('.toggle')!;
	expect(toggle.getAttribute('aria-expanded')).toBe('false');
	expect(head.classList.contains('active')).toBe(false);
	void unmount(m!);
	show(planWeek('2026-12-14'), true);
	expect(document.querySelector('.toggle')!.getAttribute('aria-expanded')).toBe('true');
	expect(document.querySelector('.head')!.classList.contains('active')).toBe(true);
});

test('Empty week: zero time reads 0 min', () => {
	show(planWeek('2026-12-28'), true);
	expect(document.querySelector('.track')!.getAttribute('aria-label')).toBe(
		'0 min done · 0 min planned'
	);
	expect(text(document.body)).not.toContain('0 s');
});

test('spec: planner / Week plan in the week header (Tab closes the picker)', () => {
	show(planWeek('2026-12-21'), true);
	document.querySelector<HTMLButtonElement>('button[aria-label="Focus week 51"]')!.click();
	flushSync();
	const list = document.querySelector<HTMLElement>('[role=listbox]')!;
	list.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }));
	flushSync();
	expect(document.querySelector('[role=listbox]')).toBeNull();
});

test('spec: planner / Active week header layout / Labelled header', () => {
	show(planWeek('2026-12-21'), true);
	expect([...more().querySelectorAll('.lbl')].map(text)).toEqual(['Time', 'Focus', 'Target']);
	expect([...more().querySelectorAll('.stat .k')].map(text)).toEqual([
		'Fitness',
		'Fatigue',
		'Form'
	]);
});

test('spec: planner / Week plan in the week header (target off the 30-minute grid)', async () => {
	show(target(5, 15), true);
	press('More time');
	await tick();
	expect(body()).toEqual({ focus: '', target_time_s: 19800 });
	void unmount(m!);
	fetchMock.mockClear();
	show(target(30, 0), true);
	press('Less time');
	await tick();
	expect(body()).toEqual({ focus: '', target_time_s: 19.5 * 3600 });
});
