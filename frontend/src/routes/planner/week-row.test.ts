import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import WeekRow from '#lib/WeekRow.svelte';
import { planWeek } from '#lib/weekfix.js';
import type { PlanWeek, WeekWorkout } from '#lib/api.js';

const onopen = vi.fn();
const onadd = vi.fn();
let m: object | undefined;

const wk = (o: Partial<WeekWorkout> = {}): WeekWorkout => ({
	id: 1,
	date: '2026-12-22',
	sport_key: 'run',
	name: 'Easy run',
	note: '',
	steps: [],
	estimate: null,
	duration_s: 1800,
	load: 25,
	pushed: false,
	status: 'planned',
	activity: null,
	...o
});
const act = (o: object = {}) => ({
	id: 'i1',
	name: 'Morning ride',
	sport_key: 'ride',
	moving_time_s: 2760,
	load: 18,
	distance_m: null,
	rpe: null,
	feel: null,
	profile: [],
	plan_match: null,
	...o
});
const show = (week: PlanWeek, active: boolean, today = '2026-12-23') => {
	m = mount(WeekRow as never, {
		target: document.body,
		props: {
			week,
			active,
			current: '2026-12-21',
			today,
			family: (k: string) => (k === 'ride' ? 'ride' : 'run'),
			onactivate: vi.fn(),
			onopen,
			onadd
		}
	});
	flushSync();
};
const day = (iso: string) =>
	document.querySelector<HTMLElement>(`section.day[data-date="${iso}"]`)!;
const text = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim();
const withDay = (monday: string, i: number, d: object) => {
	const w = planWeek(monday);
	w.days[i] = { ...w.days[i], ...d };
	return w;
};

afterEach(() => {
	if (m) void unmount(m);
	m = undefined;
	document.body.innerHTML = '';
	vi.clearAllMocks();
});

test('spec: planner / Compact weeks / Compact day', () => {
	show(
		withDay('2026-12-28', 1, { workouts: [wk({ date: '2026-12-29' })], unplanned: [act()] }),
		false
	);
	const d = day('2026-12-29');
	const tiles = [...d.querySelectorAll('.ct')];
	expect(tiles.map(text)).toEqual(['30 min 25', '46 min 18']);
	expect(d.querySelector('.tiles')!.className).toBeTruthy();
	expect(tiles[0].classList.contains('planned')).toBe(true);
	expect(tiles[1].classList.contains('planned')).toBe(false);
	expect(d.textContent).not.toContain('Easy run');
	expect(text(d.querySelector('h2')!)).toBe('Tue 29'); // the weekday hides from 1100 px
});

test('spec: planner / Compact weeks / Open from a compact week', () => {
	const w = wk({ date: '2026-12-29' });
	show(withDay('2026-12-28', 1, { workouts: [w] }), false);
	document.querySelector<HTMLButtonElement>('button[aria-label="Easy run"]')!.click();
	expect(onopen).toHaveBeenCalledWith(w);
});

test('spec: planner / Empty week / Empty compact week', () => {
	show(planWeek('2026-12-28'), false);
	expect(document.querySelectorAll('section.day')).toHaveLength(7);
	expect(document.querySelectorAll('.ct')).toHaveLength(0);
	expect(document.body.textContent).not.toContain('Nothing planned');
});

test('spec: workout-editor / Add and edit workouts with steps / No add in compact weeks', () => {
	show(planWeek('2026-12-28'), false);
	expect(document.querySelector('[aria-label="Add workout"]')).toBeNull();
});

test('spec: workout-editor / Add and edit workouts with steps / No add in the past', () => {
	show(planWeek('2026-12-21'), true, '2026-12-23');
	const adds = [...document.querySelectorAll('section.day')].map(
		(d) => !!d.querySelector('[aria-label="Add workout"]')
	);
	expect(adds).toEqual([false, false, true, true, true, true, true]);
});

test('spec: planner / Empty week / Nothing planned', () => {
	show(planWeek('2026-12-28'), true);
	expect(document.body.textContent).not.toContain('Nothing planned');
	expect(document.querySelectorAll('section.day')).toHaveLength(7);
});

test('spec: planner / Empty week / Empty past week', () => {
	show(planWeek('2026-12-14'), true);
	expect(document.body.textContent).not.toContain('Nothing planned');
	expect(document.querySelector('[aria-label="Add workout"]')).toBeNull();
});

test('spec: planner / Day contents / Done workout', () => {
	show(withDay('2026-12-21', 1, { workouts: [wk({ status: 'done', activity: act() })] }), true);
	const a = day('2026-12-22').querySelector('a')!;
	expect(a.querySelector('.linked')!.textContent).toContain('Easy run');
	expect(a.querySelector('.linked')!.getAttribute('title')).toBe('Planned 30 min');
	expect(a.getAttribute('href')).toContain('/activities/i1');
});

test('spec: planner / Day contents / Skipped workout', () => {
	show(withDay('2026-12-21', 1, { workouts: [wk({ status: 'skipped' })] }), true);
	expect(day('2026-12-22').querySelector('article')!.className).toContain('muted');
	expect(text(day('2026-12-22'))).toContain('skipped');
});

test('spec: planner / Day contents / Unplanned activity', () => {
	show(withDay('2026-12-21', 1, { unplanned: [act()] }), true);
	expect(day('2026-12-22').textContent).toContain('Morning ride');
	expect(day('2026-12-22').querySelector('.linked')).toBeNull();
});

test('spec: planner / Day contents / Day form', () => {
	show(withDay('2026-12-21', 3, { tsb: -9.4, projected: true }), true);
	const f = day('2026-12-24').querySelector('.tsb')!;
	expect(text(f)).toBe('Form -9');
	expect(f.classList.contains('projected')).toBe(true);
	expect(day('2026-12-24').textContent).not.toContain('Projected');
});

test('spec: planner / Day contents / Past day form', () => {
	show(withDay('2026-12-21', 0, { tsb: 3.2 }), true);
	const f = day('2026-12-21').querySelector('.tsb')!;
	expect(text(f)).toBe('Form 3');
	expect(f.classList.contains('projected')).toBe(false);
});

test('spec: planner / Planned tiles / Planned tile', () => {
	const estimate = {
		duration_s: 5100,
		load: 97,
		complete: true,
		missing: [],
		segments: [{ type: 'interval' as const, duration_s: 5100, intensity: 0.9 }]
	};
	const w = wk({ date: '2026-12-24', name: 'Intervals', duration_s: 5100, load: 97, estimate });
	show(withDay('2026-12-21', 3, { workouts: [w] }), true);
	const t = day('2026-12-24').querySelector('article')!;
	expect(t.querySelector('svg:not([data-sport-icon])')).not.toBeNull();
	expect(text(t)).toBe('Intervals 85 min 97 planned');
	expect(t.className).toContain('dashed');
	t.querySelector('button')!.click();
	expect(onopen).toHaveBeenCalledWith(w);
});

test('spec: planner / Planned tiles / Free text without estimate', () => {
	show(
		withDay('2026-12-21', 3, {
			workouts: [wk({ date: '2026-12-24', name: 'Padel', duration_s: null, load: null })]
		}),
		true
	);
	const t = day('2026-12-24').querySelector('article')!;
	expect(text(t)).toBe('Padel planned');
});

test('spec: workout-editor / Add and edit workouts with steps / Add a workout (control)', () => {
	show(planWeek('2026-12-21'), true);
	day('2026-12-24').querySelector<HTMLButtonElement>('[aria-label="Add workout"]')!.click();
	expect(onadd).toHaveBeenCalledWith('2026-12-24');
});

test('compact tiles: skipped is muted, activity links to its page', () => {
	show(
		withDay('2026-12-28', 1, {
			workouts: [wk({ date: '2026-12-29', status: 'skipped' })],
			unplanned: [act()]
		}),
		false
	);
	expect(day('2026-12-29').querySelector('button.ct')!.classList.contains('muted')).toBe(true);
	expect(day('2026-12-29').querySelector('a.ct')!.getAttribute('href')).toContain('/activities/i1');
});

test('spec: planner / Compact weeks / Compact day with more than two tiles (shows the two longest and +1)', () => {
	const w = (id: number, s: number) =>
		wk({ id, date: '2026-12-29', name: `W${id}`, duration_s: s });
	show(
		withDay('2026-12-28', 1, {
			workouts: [w(1, 600), w(2, 5400)],
			unplanned: [act({ id: 'i9', name: 'Long', moving_time_s: 3600 })]
		}),
		false
	);
	const d = day('2026-12-29');
	expect([...d.querySelectorAll('.ct')].map((t) => t.getAttribute('aria-label'))).toEqual([
		'W2',
		'Long'
	]);
	expect(text(d.querySelector('.plus')!)).toBe('+1');
});

test('spec: planner / Compact weeks / Compact tiles show time and load as separate parts', () => {
	show(withDay('2026-12-28', 1, { workouts: [wk({ date: '2026-12-29' })] }), false);
	expect(text(day('2026-12-29').querySelector('.ct .ld')!)).toBe('25');
});

test('a long activity name truncates and keeps its full text in a title', () => {
	// spec: planner / Activity tiles in the week / Tile of a run (design D3)
	const name = 'Very long activity name that cannot fit a narrow tile at in-between widths';
	show(withDay('2026-12-21', 1, { unplanned: [act({ name })] }), true);
	const el = day('2026-12-22').querySelector<HTMLElement>('strong .name')!;
	expect(el.textContent).toBe(name);
	expect(el.getAttribute('title')).toBe(name);
});

test('Phone viewport: a compact day names its weekday and date', () => {
	// spec: planner / Week list on a phone / Phone viewport
	show(planWeek('2026-12-21'), false);
	const h = day('2026-12-22').querySelector('h2')!;
	expect(text(h)).toBe('Tue 22');
	// from 1100 px the column shows the number alone: the weekday is its own, hideable part
	expect(h.querySelector('.wd')!.textContent.trim()).toBe('Tue');
});

// manual: planner / Week list on a phone / Desktop columns (measured in a browser, group 7)
// manual: planner / Week list on a phone / Empty days take little room (measured in a browser, group 7)

const ci = (o: object = {}) => ({
	date: '2026-12-29',
	energy: 4,
	soreness: 2,
	stress: 1,
	mood: 5,
	note: '',
	updated_at: null,
	...o
});
const circles = (iso: string) => [...day(iso).querySelectorAll<HTMLElement>('.checkin .dot')];
const showCheckIn = (o: object, active = false) =>
	show(withDay('2026-12-28', 1, { check_in: ci(o) }), active);

test.each([false, true])(
	'spec: planner / Check-in on a day / Answers as circles (%s)',
	(active) => {
		showCheckIn({}, active);
		expect(circles('2026-12-29').map(text)).toEqual(['4', '2', '1', '5']);
		expect(day('2026-12-29').querySelector('.checkin')!.getAttribute('aria-label')).toBe(
			'Check-in: Energy 4, Soreness 2, Stress 1, Mood 5'
		);
	}
);

test('spec: planner / Check-in on a day / Color means good or bad', () => {
	showCheckIn({ energy: 5, soreness: 5, stress: 1, mood: 1 });
	expect(circles('2026-12-29').map((c) => c.style.background)).toEqual([
		'var(--rating-5)',
		'var(--rating-1)',
		'var(--rating-5)',
		'var(--rating-1)'
	]);
});

test('spec: planner / Check-in on a day / Unanswered question', () => {
	showCheckIn({ energy: 3, soreness: null, stress: null, mood: 4 });
	const c = circles('2026-12-29');
	expect(c.map(text)).toEqual(['3', '', '', '4']);
	expect(c.map((x) => x.classList.contains('empty'))).toEqual([false, true, true, false]);
});

test('spec: planner / Check-in on a day / No check-in', () => {
	show(planWeek('2026-12-28'), false);
	expect(document.querySelector('.checkin')).toBeNull();
});

test('spec: planner / Check-in on a day / Details', () => {
	const onactivate = vi.fn();
	m = mount(WeekRow as never, {
		target: document.body,
		props: {
			week: withDay('2026-12-28', 1, { check_in: ci({ stress: null, note: 'Slept badly' }) }),
			active: false,
			current: '2026-12-21',
			today: '2026-12-23',
			family: () => 'run',
			onactivate,
			onopen,
			onadd
		}
	});
	flushSync();
	day('2026-12-29').querySelector<HTMLButtonElement>('.checkin')!.click();
	flushSync();
	const sheet = document.querySelector('[role="dialog"]')!;
	expect([...sheet.querySelectorAll('dt')].map(text)).toEqual([
		'Energy',
		'Soreness',
		'Stress',
		'Mood'
	]);
	expect([...sheet.querySelectorAll('dd')].map(text)).toEqual(['4', '2', '–', '5']);
	expect(sheet.textContent).toContain('Slept badly');
	expect(onactivate).not.toHaveBeenCalled();
});

test('spec: planner / Alcohol in the check-in details / Alcohol in the details', () => {
	showCheckIn({ alcohol: 2 });
	day('2026-12-29').querySelector<HTMLButtonElement>('.checkin')!.click();
	flushSync();
	const sheet = document.querySelector('[role="dialog"]')!;
	expect([...sheet.querySelectorAll('dt')].at(-1)!.textContent).toBe('Alcohol the day before');
	expect([...sheet.querySelectorAll('dd')].at(-1)!.textContent).toBe('A lot');
});

test('spec: planner / Check-in on a day / Details (note only; markup and unicode stay text)', () => {
	const note = 'Zmęczony 😴\n<b>ciężkie nogi</b>';
	showCheckIn({ energy: null, soreness: null, stress: null, mood: null, note }, true);
	expect(circles('2026-12-29').map((c) => c.classList.contains('empty'))).toEqual(
		Array(4).fill(true)
	);
	day('2026-12-29').querySelector<HTMLButtonElement>('.checkin')!.click();
	flushSync();
	const p = document.querySelector('[role="dialog"] p')!;
	expect(p.textContent).toBe(note);
	expect(p.querySelector('b')).toBeNull();
});

test('spec: planner / Check-in on a day / Details (closes on a second press and on Escape)', () => {
	showCheckIn({});
	const b = day('2026-12-29').querySelector<HTMLButtonElement>('.checkin')!;
	const press = () => {
		b.click();
		flushSync();
	};
	const dialog = () => document.querySelector('[role="dialog"]');
	press();
	expect(b.getAttribute('aria-expanded')).toBe('true');
	expect(dialog()!.querySelector('p')).toBeNull(); // no note, no empty paragraph
	press();
	expect(dialog()).toBeNull();
	press();
	dialog()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
	flushSync();
	expect(dialog()).toBeNull();
	expect(b.getAttribute('aria-expanded')).toBe('false');
	expect(document.activeElement).toBe(b);
});

// manual: planner / Check-in on a day / Compact week on a desktop (measured in a browser, task 4.2)
// manual: planner / Week list on a phone / Circles on a narrow phone (measured in a browser, task 4.2)
