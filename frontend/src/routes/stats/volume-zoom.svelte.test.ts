import { afterEach, expect, test } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

import type { StatsWeek } from '#lib/api.js';
import { weekBars } from '#lib/stats.js';
import WeeklyVolume from '#lib/WeeklyVolume.svelte';

let m: object;
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
});

const wk = (i: number): StatsWeek => ({
	week_start: new Date(Date.UTC(2026, 11, 21) - i * 7 * 864e5).toISOString().slice(0, 10),
	moving_time_s: 3600,
	sessions: 1,
	distance_m: null,
	ascent_m: null,
	load: 0,
	feel: null,
	rpe: null,
	groups: [
		{
			group: 'all_run',
			moving_time_s: 3600,
			sessions: 1,
			distance_m: null,
			ascent_m: null,
			load: 0,
			hr_zones_s: []
		}
	],
	plan: null
});
const weeks = (n: number) => Array.from({ length: n }, (_, i) => wk(i));

test('weekly volume bars of weeks in both ranges move and resize in place', () => {
	// spec: stats / Weekly volume chart / Weekly volume zooms
	const s = $state({ weeks: weeks(4) });
	m = mount(WeeklyVolume, {
		target: document.body,
		props: {
			get bars() {
				return weekBars(s.weeks);
			}
		}
	});
	flushSync();
	const newest = document.querySelectorAll<HTMLElement>('.col')[3];
	expect([newest.style.left, newest.style.width]).toEqual(['75%', '25%']);
	s.weeks = weeks(8);
	flushSync();
	expect([...document.querySelectorAll('.col')]).toContain(newest); // same element: its box transitions
	expect([newest.style.left, newest.style.width]).toEqual(['87.5%', '12.5%']);
});
