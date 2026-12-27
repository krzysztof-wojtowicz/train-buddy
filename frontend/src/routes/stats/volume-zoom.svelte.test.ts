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

const finger = (el: Element, type: string, clientX = 0) =>
	el.dispatchEvent(new PointerEvent(type, { clientX, pointerType: 'touch', bubbles: true }));

test('drag over the bars', () => {
	// spec: stats / Volume and heatmap under a finger / Drag over the bars
	m = mount(WeeklyVolume, { target: document.body, props: { bars: weekBars(weeks(4)) } });
	flushSync();
	const chart = document.querySelector<HTMLElement>('.chart')!;
	chart.getBoundingClientRect = () => ({ left: 0, width: 400 }) as DOMRect;
	const cols = [...document.querySelectorAll('.col')];
	const tip = () => document.querySelector('.tip strong')?.textContent;
	const label = (i: number) => cols[i].getAttribute('aria-label')!.replace('Week of ', '');
	finger(cols[1], 'pointerdown', 150);
	flushSync();
	expect(tip()).toBe(label(1));
	finger(cols[1], 'pointermove', 250);
	flushSync();
	expect(tip()).toBe(label(2));
	finger(cols[1], 'pointermove', 900); // past the edge: the last bar
	flushSync();
	expect(tip()).toBe(label(3));
	finger(cols[1], 'pointerup');
	flushSync();
	expect(tip()).toBe(label(3));
	finger(document.body, 'pointerdown'); // a tapped button may hold no focus on iOS
	flushSync();
	expect(tip()).toBeUndefined();
	finger(cols[1], 'pointerdown', 150);
	finger(cols[1], 'pointercancel'); // the page scrolls instead
	flushSync();
	expect(tip()).toBeUndefined();
});
