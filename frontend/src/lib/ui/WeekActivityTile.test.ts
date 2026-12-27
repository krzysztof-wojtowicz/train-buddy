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
const lines = (a: Element) =>
	[...a.querySelectorAll('.meta')].map((l) =>
		[...l.querySelectorAll('.num')].map((n) => n.textContent)
	);
const act = (o: object = {}) => ({
	id: 'i1',
	name: 'Run',
	sport_key: 'run',
	moving_time_s: 3720,
	load: 64,
	distance_m: 12100,
	rpe: 7,
	feel: 4,
	profile: [],
	plan_match: null,
	...o
});

test('tile of a run', () => {
	// spec: planner / Activity tiles in the week / Tile of a run
	const a = render({ activity: act() });
	const t = a.textContent.replace(/\s+/g, ' ');
	expect(t).toContain('62 min');
	expect(t).toContain('12.1 km');
	expect(t).toContain('64');
	expect(t).toContain('7/10');
	expect(a.querySelector('[data-feel="4"]')).not.toBeNull();
	expect(a.getAttribute('href')).toBe('/activities/i1');
	expect(a.querySelector('.effort')).not.toBeNull();
	expect(lines(a)).toEqual([
		['62', '12.1'],
		['64', '7', '10']
	]);
	expect(a.querySelectorAll('.meta')[1].querySelector('[data-feel="4"]')).not.toBeNull();
});

test('tile without feedback', () => {
	// spec: planner / Activity tiles in the week / Tile without feedback
	const a = render({ activity: act({ distance_m: null, rpe: null, feel: null }) });
	expect(a.querySelector('.effort')).toBeNull();
	expect(a.textContent).not.toContain('km');
	expect(lines(a)).toEqual([['62'], ['64']]);
});

test('tile shows the planned line', () => {
	// spec: planner / Day contents / Done workout
	const a = render({ activity: act(), planned: { name: 'Easy run', duration_s: 1800 } });
	const t = a.querySelector('.linked')!;
	expect(t.textContent).toContain('Easy run');
	expect(t.getAttribute('title')).toBe('Planned 30 min');
});

const seg = { type: 'interval', duration_s: 60, intensity: 0.8 };

test('Week tile profile', () => {
	// spec: planner / Activity tiles in the week / Week tile profile
	const a = render({ activity: act({ profile: Array(10).fill(seg) }) });
	expect(a.querySelectorAll('svg[aria-label="Workout profile"] rect')).toHaveLength(10);
});

const planned = { name: '4x8 threshold', duration_s: 3600 };
const linked = (match: unknown) =>
	render({ activity: act({ plan_match: match }), planned })
		.querySelector('.linked')!
		.textContent.replace(/\s+/g, ' ');

test('Paired score', () => {
	// spec: planner / Plan match on the week tile / Paired score
	expect(linked({ score: 92, approximate: false, workout_name: 'x' })).toContain(
		'92% 4x8 threshold'
	);
});

test('Approximate score', () => {
	// spec: planner / Plan match on the week tile / Approximate score
	expect(linked({ score: 87, approximate: true, workout_name: 'x' })).toContain('~87%');
});

test('No score', () => {
	// spec: planner / Plan match on the week tile / No score
	expect(linked(null)).not.toContain('%');
	expect(document.querySelector('.linked .chip svg')).not.toBeNull();
	expect(document.querySelector('.linked')!.textContent).toContain('4x8 threshold');
});
