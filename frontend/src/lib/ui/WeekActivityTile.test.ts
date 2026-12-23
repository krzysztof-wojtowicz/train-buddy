import { afterEach, expect, test, vi } from 'vitest';
import { type Component, flushSync, mount, unmount } from 'svelte';
import WeekActivityTile from './WeekActivityTile.svelte';

let mounted: object[] = [];
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
});
const render = (props: Record<string, unknown>) => {
	mounted.push(
		mount(WeekActivityTile as Component<Record<string, unknown>>, {
			target: document.body,
			props: { family: 'run', ...props }
		})
	);
	flushSync();
	return document.querySelector('a')!;
};
const act = (o: object = {}) => ({
	id: 'i1',
	name: 'Run',
	sport_key: 'run',
	moving_time_s: 3720,
	load: 64,
	distance_m: 12100,
	rpe: 7,
	feel: 4,
	...o
});

test('tile of a run', () => {
	// spec: planner / Activity tiles in the week / Tile of a run
	const a = render({ activity: act() });
	const t = a.textContent.replace(/\s+/g, ' ');
	expect(t).toContain('1 h 2 min');
	expect(t).toContain('12.1 km');
	expect(t).toContain('64');
	expect(t).toContain('7/10');
	expect(a.querySelector('[data-feel="4"]')).not.toBeNull();
	expect(a.getAttribute('href')).toBe('/activities/i1');
	expect(a.querySelector('.effort')).not.toBeNull();
});

test('tile without feedback', () => {
	// spec: planner / Activity tiles in the week / Tile without feedback
	const a = render({ activity: act({ distance_m: null, rpe: null, feel: null }) });
	expect(a.querySelector('.effort')).toBeNull();
	expect(a.textContent).not.toContain('km');
	expect([...a.querySelectorAll('.num')].map((n) => n.textContent)).toEqual(['1', '2', '64']);
});

test('tile shows the planned line', () => {
	// spec: planner / Day contents / Done workout
	const a = render({ activity: act(), planned: { name: 'Easy run', duration_s: 1800 } });
	const t = a.querySelector('[title]')!;
	expect(t.textContent).toContain('Easy run');
	expect(t.getAttribute('title')).toBe('Planned 30 min');
});
