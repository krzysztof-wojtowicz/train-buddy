import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

import type { StatsGroup, StatsWeek } from '#lib/api.js';
import WeeklyTable from '#lib/WeeklyTable.svelte';

let m: object;
afterEach(() => {
	void unmount(m);
	Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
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
	expect(txt(cell(r, 'time'))).toBe('1:00');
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
	expect(txt(cell(r, 'time'))).toBe('4:00');
	pickRun();
	expect(txt(cell(r, 'time'))).toBe('4:00'); // still the old value on the first frame
	await vi.waitFor(() => expect(txt(cell(r, 'time'))).toBe('1:00'));
	expect(rows()[0]).toBe(r); // same row, values moved in place
});

test('with reduced motion the group change is immediate', () => {
	// spec: stats / Smooth group change in the weekly table / Reduced motion on group change
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	twoGroups();
	pickRun();
	expect(txt(cell(rows()[0], 'time'))).toBe('1:00');
	vi.unstubAllGlobals();
});

test('zone cells show seconds and a spacer widens the gap before Z1', () => {
	// spec: stats / Zone heat cells / Seconds in zone cells
	// spec: stats / Zone heat cells / Gap before the zones
	show([wk('2026-12-14', [grp('all_run', 2, [0, 3909])])]);
	expect(txt(cell(rows()[0], 'z2'))).toBe('1:05:09');
	expect(cell(rows()[0], 'z1').previousElementSibling!.classList).toContain('spacer');
	expect(cell(rows()[0], 'z2').previousElementSibling).toBe(cell(rows()[0], 'z1'));
});

test('a row opens its week in the Planner', () => {
	// spec: stats / Weekly table / Open the week in the Planner
	show([wk('2026-12-14', [grp('all_run', 1)])]);
	expect(rows()[0].getAttribute('href')).toBe('/planner?week=2026-12-14');
	expect(txt(rows()[0])).toContain('W51');
	expect(txt(rows()[0])).toContain('14 Dec');
});

test('plan is a count colored by the share of workouts done, a dash without plan', () => {
	// spec: stats / Weekly table / Compliance colors
	const done = (done: number, planned: number) => ({ planned, done, planned_s: 100, done_s: 10 });
	show([
		wk('2026-12-28', [grp('all_run', 1)], done(19, 20)),
		wk('2026-12-21', [grp('all_run', 1)], done(4, 5)),
		wk('2026-12-14', [grp('all_run', 1)], done(1, 2)),
		wk('2026-12-07', [grp('all_run', 1)]),
		wk('2026-11-30', [grp('all_run', 1)], done(0, 3))
	]);
	const c = rows().map((r) => cell(r, 'plan'));
	expect(c.map((e) => e.style.color)).toEqual([
		'var(--success)',
		'var(--warning)',
		'var(--danger)',
		'',
		'var(--danger)' // nothing done is 0%, not "no plan"
	]);
	expect(c.map(txt)).toEqual(['19/20', '4/5', '1/2', '–', '0/3']);
	expect(txt(rows()[0].querySelector('.sub')!)).toBe('19/20'); // the phone row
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
	// spec: stats / Weekly table layout / Header alignment
	show([wk('2026-12-14', [grp('all_run', 1, [3600])])]);
	const heads = [...document.querySelectorAll<HTMLElement>('.th > span:not(.spacer)')];
	expect(heads[0].textContent).toBe('Week');
	expect(heads[0].classList.contains('num')).toBe(false);
	expect(heads.slice(1).every((h) => h.classList.contains('num'))).toBe(true);
	const cells = [...rows()[0].querySelectorAll(':scope > :not(.spacer)')];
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
	// jsdom has no layout: the cells shown on phones are those without the opt class
	twoGroups();
	pickRun();
	const r = rows()[0];
	await vi.waitFor(() => expect(txt(cell(r, 'time'))).toBe('1:00'));
	expect(cell(r, 'time').classList).not.toContain('opt');
});

test('there is one Time column, the week total for All', () => {
	// spec: stats / Weekly table / One time column
	twoGroups();
	const heads = [...document.querySelectorAll('.th > span')].map(txt);
	expect(heads.slice(0, 5)).toEqual(['Week', 'Units', 'Feel', 'Plan', 'Time']);
	expect(heads.filter((h) => h === 'Time' || h === 'Total')).toEqual(['Time']);
	expect(rows()[0].querySelectorAll('[data-col="time"]')).toHaveLength(1);
	expect(txt(cell(rows()[0], 'time'))).toBe('4:00');
});

test('Z1 to Z7 share one track definition wide enough for the longest time', () => {
	// spec: stats / Weekly table layout / Same badge size
	// spec: stats / Weekly table layout / Longest time fits
	// jsdom has no layout: rendered sizes are checked in a browser (task 9.2)
	show([wk('2026-12-14', [grp('all_run', 13, [0, 45296])])]);
	const cols = document.querySelector<HTMLElement>('.table')!.style.getPropertyValue('--cols');
	expect(cols.endsWith(' 0.75rem repeat(7, minmax(4.6rem, 1.4fr))')).toBe(true);
	expect(txt(cell(rows()[0], 'z2'))).toBe('12:34:56');
});

// happy-dom lays nothing out: the card's width is stubbed
const cardWidth = (px: number) =>
	Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
		configurable: true,
		get: () => px
	});
const eight = () =>
	show([
		wk(
			'2026-12-14',
			['all_run', 'all_ride', 'orienteering', 'padel', 'disc_golf', 'winter', 'other'].map((g) =>
				grp(g, 1)
			)
		)
	]);

test('Many groups on a phone: the group is chosen from an option list', async () => {
	// spec: stats / Weekly table / Many groups on a phone
	cardWidth(370);
	eight();
	expect(document.querySelector('[role="group"][aria-label="Group"]')).toBeNull();
	const trigger = document.querySelector<HTMLButtonElement>('button[aria-label="Group"]')!;
	expect(txt(trigger)).toBe('All');
	trigger.click();
	flushSync();
	const opts = [...document.querySelectorAll<HTMLElement>('[role=option]')];
	expect(opts).toHaveLength(8);
	opts.find((o) => txt(o) === 'All run')!.click();
	flushSync();
	expect(txt(trigger)).toBe('All run');
	await vi.waitFor(() => expect(txt(cell(rows()[0], 'time'))).toBe('1:00'));
});

test('Many groups on a desktop: the groups are a toggle', () => {
	// spec: stats / Weekly table / Many groups on a desktop
	cardWidth(1200);
	eight();
	expect(document.querySelectorAll('[role="group"][aria-label="Group"] button')).toHaveLength(8);
	expect(document.querySelector('button[aria-haspopup="listbox"]')).toBeNull();
});

test.each([
	[699, true],
	[700, false]
])('a card %i px wide offers an option list: %s', (px, list) => {
	// spec: stats / Weekly table / Many groups on a phone
	cardWidth(px);
	eight();
	expect(document.querySelector('button[aria-haspopup="listbox"]') !== null).toBe(list);
});
