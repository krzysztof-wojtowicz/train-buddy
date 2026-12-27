import { afterEach, expect, test } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

import type { StatsGroup, StatsWeek } from '#lib/api.js';
import SportSplit from '#lib/SportSplit.svelte';

let m: object;
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
});

const grp = (group: string, h: number): StatsGroup => ({
	group,
	moving_time_s: h * 3600,
	sessions: 5,
	distance_m: 30000,
	ascent_m: null,
	load: 0,
	hr_zones_s: []
});
const wk = (groups: StatsGroup[]): StatsWeek => ({
	week_start: '2026-12-14',
	moving_time_s: groups.reduce((a, g) => a + g.moving_time_s, 0),
	sessions: 1,
	distance_m: null,
	ascent_m: null,
	load: 0,
	feel: null,
	rpe: null,
	groups,
	plan: null
});

test('sport split segments and rows update in place when the range changes', () => {
	// spec: stats / Smooth range change of the Stats sections / Every section animates
	const s = $state({ weeks: [wk([grp('all_run', 10), grp('all_ride', 10)])] });
	m = mount(SportSplit, {
		target: document.body,
		props: {
			get weeks() {
				return s.weeks;
			}
		}
	});
	flushSync();
	const seg = document.querySelector<HTMLElement>('.stack span')!;
	const row = document.querySelector('.row')!;
	expect(seg.style.width).toBe('50%');
	s.weeks = [wk([grp('all_run', 30), grp('all_ride', 10)])];
	flushSync();
	const same = [...document.querySelectorAll<HTMLElement>('.stack span')];
	expect(same).toContain(seg); // same element: its width transitions
	expect(same.map((e) => Math.round(parseFloat(e.style.width)))).toContain(75);
	expect([...document.querySelectorAll('.row')]).toContain(row);
});

test('values are grouped with their units', () => {
	// spec: stats / Sport split value grouping / Values grouped with their units
	m = mount(SportSplit, { target: document.body, props: { weeks: [wk([grp('all_run', 15)])] } });
	flushSync();
	const groups = [...document.querySelectorAll('.meta .grp')].map((g) => g.textContent.trim());
	expect(groups).toEqual(['100%', '30.0\u00a0km', '5 sessions']);
	expect(document.querySelectorAll('.meta .sep')).toHaveLength(2);
});
