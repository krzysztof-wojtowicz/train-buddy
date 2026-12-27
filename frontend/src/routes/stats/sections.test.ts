import { afterEach, expect, test } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

import type { StatsGroup, StatsWeek } from '#lib/api.js';
import SportSplit from '#lib/SportSplit.svelte';
import { weekBars } from '#lib/stats.js';
import WeeklyVolume from '#lib/WeeklyVolume.svelte';

let m: object;
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
});
const show = (C: never, props: Record<string, unknown>) => {
	m = mount(C, { target: document.body, props });
	flushSync();
};
const text = () => (document.body.textContent ?? '').replaceAll('\u00a0', ' ');

const grp = (group: string, h: number, over: Partial<StatsGroup> = {}): StatsGroup => ({
	group,
	moving_time_s: h * 3600,
	sessions: 2,
	distance_m: null,
	ascent_m: null,
	load: h * 10,
	hr_zones_s: [],
	...over
});
const wk = (week_start: string, groups: StatsGroup[]): StatsWeek => ({
	week_start,
	moving_time_s: 0,
	sessions: groups.length,
	distance_m: null,
	ascent_m: null,
	load: 0,
	feel: null,
	rpe: null,
	groups,
	plan: null
});

test('sport split lists groups by share with a proportional bar', () => {
	// spec: stats / Sport split / Two groups
	show(SportSplit as never, {
		weeks: [wk('2026-12-14', [grp('all_run', 15), grp('all_ride', 30, { distance_m: 900000 })])]
	});
	const rows = [...document.querySelectorAll('.row')].map((r) =>
		r.textContent.replaceAll('\u00a0', ' ')
	);
	expect(rows[0]).toContain('All ride');
	expect(rows[0]).toContain('67%');
	expect(rows[0]).toContain('30 h');
	expect(rows[1]).toContain('All run');
	expect(rows[1]).toContain('33%');
	const widths = [...document.querySelectorAll<HTMLElement>('.stack span')].map((s) =>
		Math.round(parseFloat(s.style.width))
	);
	expect(widths).toEqual([67, 33]);
});

test('a group without distance shows no distance', () => {
	// spec: stats / Sport split / Group without distance
	show(SportSplit as never, { weeks: [wk('2026-12-14', [grp('other', 2)])] });
	expect(text()).toContain('2 sessions');
	expect(text()).not.toContain('km');
});

const volume = [
	wk('2026-12-07', [grp('all_run', 1, { distance_m: 10000 })]),
	wk('2026-12-14', [
		grp('all_run', 2, { distance_m: 20000 }),
		grp('all_ride', 3, { distance_m: null })
	])
];
const segs = () =>
	[...document.querySelectorAll('.col')].map((c) => c.querySelectorAll('.seg').length);

test('toggle distance drops groups without distance', () => {
	// spec: stats / Weekly volume chart / Toggle distance
	show(WeeklyVolume as never, { bars: weekBars([...volume].reverse()) });
	expect(segs()).toEqual([1, 2]); // oldest left
	[...document.querySelectorAll<HTMLElement>('[aria-label="Volume"] button')]
		.find((b) => b.textContent === 'Distance')!
		.click();
	flushSync();
	expect(segs()).toEqual([1, 1]);
});

test('hovering a bar shows the week and each group value', () => {
	// spec: stats / Weekly volume chart / Week details on hover
	show(WeeklyVolume as never, { bars: weekBars([...volume].reverse()) });
	document.querySelectorAll<HTMLElement>('.col')[1].dispatchEvent(new PointerEvent('pointerenter'));
	flushSync();
	const tip = document.querySelector('[role="tooltip"]')!.textContent.replaceAll('\u00a0', ' ');
	expect(tip).toContain('14 Dec');
	expect(tip).toContain('All run 2 h 0 min');
	expect(tip).toContain('All ride 3 h 0 min');
});

test('every bar has its week date on the axis', () => {
	// spec: stats / Weekly volume chart / Dates on the axis
	show(WeeklyVolume as never, { bars: weekBars([...volume].reverse()) });
	const labs = [...document.querySelectorAll('.axis .lab')].map((l) => l.textContent);
	expect(labs).toEqual(['7 Dec', '14 Dec']);
});

test('a year of bars labels every other week and keeps the rest empty', () => {
	// spec: stats / Weekly volume chart / Dates on the axis
	const many = Array.from({ length: 52 }, (_, i) =>
		wk(new Date(Date.UTC(2026, 0, 5 + 7 * i)).toISOString().slice(0, 10), [grp('all_run', 1)])
	).reverse();
	show(WeeklyVolume as never, { bars: weekBars(many) });
	const labs = [...document.querySelectorAll('.axis .lab')];
	expect(labs).toHaveLength(52);
	expect(labs.filter((l) => !l.classList.contains('skip'))).toHaveLength(26);
	expect(labs.at(-1)!.classList.contains('skip')).toBe(false); // the newest week is always shown
});

test('the hover strip is one centered row with the date and the values', () => {
	// spec: stats / Weekly volume chart / Centered hover summary
	show(WeeklyVolume as never, { bars: weekBars([...volume].reverse()) });
	document.querySelectorAll<HTMLElement>('.col')[1].dispatchEvent(new PointerEvent('pointerenter'));
	flushSync();
	const tip = document.querySelector('.tip')!;
	expect(tip.querySelector('strong')!.textContent).toBe('14 Dec');
	expect(tip.querySelectorAll(':scope > span')).toHaveLength(2);
});

test('sport split rows show label and time as primary, the rest muted', () => {
	// spec: stats / Sport split / Row hierarchy
	show(SportSplit as never, {
		weeks: [wk('2026-12-14', [grp('all_run', 15, { distance_m: 100000 })])]
	});
	const row = document.querySelector('.row')!;
	expect(row.querySelector('.name')!.textContent).toContain('All run');
	expect(row.querySelector('.time')!.textContent.replaceAll('\u00a0', ' ')).toBe('15 h 0 min');
	const meta = row.querySelector('.meta')!;
	expect(meta.classList.contains('muted')).toBe(true);
	expect(meta.textContent.replaceAll('\u00a0', ' ')).toContain('100%');
});

test('a finger passing over a bar opens no hover strip', () => {
	// spec: app-shell / No hover effects on touch screens / Scroll over cards (hover handlers)
	show(WeeklyVolume as never, { bars: weekBars([...volume].reverse()) });
	document
		.querySelector('.col')!
		.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
	flushSync();
	expect(document.querySelector('[role="tooltip"]')!.textContent.trim()).toBe('');
});
