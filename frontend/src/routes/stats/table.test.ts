import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

import type { StatsGroup, StatsWeek } from '#lib/api.js';
import WeeklyTable from '#lib/WeeklyTable.svelte';

let m: object;
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
});

const grp = (group: string, h: number, zones: number[] = []): StatsGroup => ({
	group,
	moving_time_s: h * 3600,
	sessions: 1,
	distance_m: h * 10000,
	ascent_m: h * 100,
	load: 0,
	hr_zones_s: zones
});
const wk = (
	week_start: string,
	groups: StatsGroup[],
	plan: StatsWeek['plan'] = null
): StatsWeek => ({
	week_start,
	moving_time_s: groups.reduce((a, g) => a + g.moving_time_s, 0),
	sessions: groups.length,
	distance_m: null,
	ascent_m: null,
	load: 0,
	feel: null,
	rpe: null,
	groups,
	plan
});
const show = (weeks: StatsWeek[]) => {
	m = mount(WeeklyTable, { target: document.body, props: { weeks } });
	flushSync();
};
const rows = () => [...document.querySelectorAll<HTMLElement>('a.row')];
const cell = (row: HTMLElement, col: string) =>
	row.querySelector<HTMLElement>(`[data-col="${col}"]`)!;
const txt = (e: Element) => e.textContent.replaceAll(' ', ' ').trim();

const plan = (planned_s: number, done_s: number) => ({ planned: 2, done: 1, planned_s, done_s });

const pickRun = () => {
	[...document.querySelectorAll<HTMLElement>('[aria-label="Group"] button')]
		.find((b) => b.textContent === 'All run')!
		.click();
	flushSync();
};
const twoGroups = () =>
	show([wk('2026-12-14', [grp('all_run', 1, [0, 1800]), grp('all_ride', 3, [0, 600])])]);

test('picking a group shows its time, share, distance, ascent and zones', async () => {
	// spec: stats / Weekly table / Pick a group
	twoGroups();
	pickRun();
	const r = rows()[0];
	await vi.waitFor(() => expect(txt(cell(r, 'z2'))).toBe('0:30:00'));
	expect(txt(cell(r, 'gtime'))).toBe('1:00');
	expect(txt(cell(r, 'share'))).toBe('25%');
	expect(txt(cell(r, 'dist'))).toBe('10.0 km');
	expect(txt(cell(r, 'ascent'))).toBe('100 m');
});

test('the group toggle lists All, All run, All ride, other groups and Other last', () => {
	// spec: stats / Weekly table / Group order
	show([
		wk('2026-12-14', [grp('other', 9), grp('padel', 2), grp('all_ride', 3), grp('all_run', 1)])
	]);
	const labels = [...document.querySelectorAll('[aria-label="Group"] button')].map((b) =>
		b.textContent?.trim()
	);
	expect(labels).toEqual(['All', 'All run', 'All ride', 'Padel', 'Other']);
});

test('zone times are centered in their badge', () => {
	show([wk('2026-12-14', [grp('all_run', 1, [0, 1800])])]);
	expect(cell(rows()[0], 'z2').classList).toContain('zc');
});

test('picking a group tweens the values instead of swapping them', async () => {
	// spec: stats / Smooth group change in the weekly table / Pick a group smoothly
	twoGroups();
	const r = rows()[0];
	expect(txt(cell(r, 'gtime'))).toBe('4:00');
	pickRun();
	expect(txt(cell(r, 'gtime'))).toBe('4:00'); // still the old value on the first frame
	await vi.waitFor(() => expect(txt(cell(r, 'gtime'))).toBe('1:00'));
	expect(rows()[0]).toBe(r); // same row, values moved in place
});

test('with reduced motion the group change is immediate', () => {
	// spec: stats / Smooth group change in the weekly table / Reduced motion on group change
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	twoGroups();
	pickRun();
	expect(txt(cell(rows()[0], 'gtime'))).toBe('1:00');
	vi.unstubAllGlobals();
});

test('zone cells show seconds and Z1 sits after a wider gap', () => {
	// spec: stats / Zone heat cells / Seconds in zone cells
	// spec: stats / Zone heat cells / Gap before the zones
	show([wk('2026-12-14', [grp('all_run', 2, [0, 3909])])]);
	expect(txt(cell(rows()[0], 'z2'))).toBe('1:05:09');
	expect(cell(rows()[0], 'z1').classList.contains('z1')).toBe(true);
	expect(cell(rows()[0], 'z2').classList.contains('z1')).toBe(false);
});

test('a row opens its week in the Planner', () => {
	// spec: stats / Weekly table / Open the week in the Planner
	show([wk('2026-12-14', [grp('all_run', 1)])]);
	expect(rows()[0].getAttribute('href')).toBe('/planner?week=2026-12-14');
	expect(txt(rows()[0])).toContain('W51');
	expect(txt(rows()[0])).toContain('14 Dec');
});

test('compliance is colored by how much of the plan was done, a dash without plan', () => {
	// spec: stats / Weekly table / Compliance colors
	show([
		wk('2026-12-28', [grp('all_run', 1)], plan(100, 95)),
		wk('2026-12-21', [grp('all_run', 1)], plan(100, 80)),
		wk('2026-12-14', [grp('all_run', 1)], plan(100, 50)),
		wk('2026-12-07', [grp('all_run', 1)])
	]);
	const c = rows().map((r) => cell(r, 'plan'));
	expect(c.map((e) => e.style.color)).toEqual([
		'var(--success)',
		'var(--warning)',
		'var(--danger)',
		''
	]);
	expect(txt(c[0])).toBe('1/2 · 95%');
	expect(txt(c[3])).toBe('–');
});

test('the strongest zone cell of the column gets the strongest tint', () => {
	// spec: stats / Zone heat cells / Strongest cell
	show([
		wk('2026-12-14', [grp('all_run', 1, [0, 3600])]),
		wk('2026-12-07', [grp('all_run', 1, [0, 1800])])
	]);
	const tint = (r: HTMLElement) => cell(r, 'z2').dataset.tint;
	expect(tint(rows()[0])).toBe('60');
	expect(tint(rows()[1])).toBe('35');
	expect(cell(rows()[0], 'z1').dataset.tint).toBeUndefined();
});

test('each row carries a zone share bar for phones', () => {
	// spec: stats / Zone heat cells / Phone rows
	show([wk('2026-12-14', [grp('all_run', 1, [900, 2700])])]);
	const widths = [...rows()[0].querySelectorAll<HTMLElement>('.zbar span')].map((s) =>
		parseFloat(s.style.width)
	);
	expect(widths).toEqual([25, 75]);
});

test('numeric headers carry the num class like their cells, text headers do not', () => {
	// spec: stats / Weekly table header alignment / Header alignment
	show([wk('2026-12-14', [grp('all_run', 1, [3600])])]);
	const heads = [...document.querySelectorAll<HTMLElement>('.th > span')];
	expect(heads[0].textContent).toBe('Week');
	expect(heads[0].classList.contains('num')).toBe(false);
	expect(heads.slice(1).every((h) => h.classList.contains('num'))).toBe(true);
	const cells = [...rows()[0].children];
	expect(cells.slice(1, -1).every((c) => c.classList.contains('num'))).toBe(true);
});

test('all seven zone columns are always shown', () => {
	// spec: stats / Weekly table / Always seven zones
	show([wk('2026-12-14', [grp('all_run', 1, [600, 1200])])]);
	const heads = [...document.querySelectorAll('.th > span')].map((h) => txt(h));
	expect(heads.slice(-7)).toEqual(['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7']);
	expect(rows()[0].querySelectorAll('.heat')).toHaveLength(7);
});

test('the phone time is the picked group time, not the week total', async () => {
	// spec: stats / Weekly table / Phone time of the picked group
	// jsdom has no layout: the cell shown on phones is the one without the opt/desk classes
	twoGroups();
	pickRun();
	const r = rows()[0];
	await vi.waitFor(() => expect(txt(cell(r, 'gtime'))).toBe('1:00'));
	expect(cell(r, 'gtime').matches('.opt, .desk')).toBe(false);
	expect(cell(r, 'time').classList.contains('desk')).toBe(true);
	expect(txt(cell(r, 'time'))).toBe('4:00');
});
