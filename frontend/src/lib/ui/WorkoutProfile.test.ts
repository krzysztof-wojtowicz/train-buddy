import { afterEach, expect, test } from 'vitest';
import { type Component, flushSync, mount, unmount } from 'svelte';
import type { Segment } from '../api';
import WorkoutProfile from './WorkoutProfile.svelte';

let m: object | null = null;
afterEach(() => {
	if (m) void unmount(m);
	m = null;
	document.body.innerHTML = '';
});
const render = (segments: Segment[]) => {
	m = mount(WorkoutProfile as Component<{ segments: Segment[] }>, {
		target: document.body,
		props: { segments }
	});
	flushSync();
	return [...document.querySelectorAll('rect')];
};
const seg = (type: Segment['type'], duration_s: number | null, intensity: number | null) => ({
	type,
	duration_s,
	intensity
});
const h = (r: Element) => +r.getAttribute('height')!;

test('Profile of intervals', () => {
	// spec: workout-editor / Workout profile / Profile of intervals
	const s = [
		seg('warmup', 600, 0.6),
		...Array.from({ length: 10 }, () => [seg('interval', 180, 1.1), seg('rest', 120, 0.5)]).flat(),
		seg('cooldown', 600, 0.5)
	];
	const rects = render(s);
	expect(rects).toHaveLength(22);
	const tallest = Math.max(...rects.map(h));
	expect(rects.filter((r) => h(r) === tallest).every((r) => r.dataset.type === 'interval')).toBe(
		true
	);
});

test('minimal size for missing duration and intensity', () => {
	// spec: workout-editor / Workout profile / Profile of intervals (design D8)
	const rects = render([seg('interval', 1000, 1), seg('interval', null, null)]);
	expect(+rects[1].getAttribute('width')!).toBeCloseTo(20);
	expect(h(rects[1])).toBeCloseTo(10);
	void unmount(m!);
	document.body.innerHTML = '';
	const [tiny] = render([seg('rest', null, null)]);
	expect(+tiny.getAttribute('width')!).toBe(1);
});

test('type colors come from tokens', () => {
	// spec: workout-editor / Workout profile / Profile of intervals
	const f = render([
		seg('warmup', 1, 0.6),
		seg('interval', 1, 1.1),
		seg('rest', 1, 0.5),
		seg('cooldown', 1, 0.5),
		seg('interval', 1, null)
	]).map((r) => r.getAttribute('fill'));
	expect(f).toEqual([
		'var(--step-warmup)',
		'var(--zone-5)',
		'var(--step-rest)',
		'var(--step-cooldown)',
		'var(--step-rest)'
	]);
});

test('Interval color by zone', () => {
	// spec: workout-editor / Workout profile / Interval color by zone
	const [z2, z5] = render([seg('interval', 60, 0.65), seg('interval', 60, 1.1)]);
	expect(z2.getAttribute('fill')).toBe('var(--zone-2)');
	expect(z5.getAttribute('fill')).toBe('var(--zone-5)');
	expect(h(z5)).toBeGreaterThan(h(z2));
});

test('Steady color by zone', () => {
	// spec: workout-editor / Workout profile / Steady color by zone
	const [z2] = render([seg('interval', 60, 0.65)]);
	expect(z2.getAttribute('fill')).toBe('var(--zone-2)');
	expect(h(z2)).toBeCloseTo((2 / 7) * 100);
});

test('Easy run as one warm-up', () => {
	// spec: workout-editor / Workout profile / Easy run as one warm-up
	const [r] = render([seg('warmup', 3600, 0.65)]);
	expect(r.getAttribute('fill')).toBe('var(--step-warmup)');
	expect(h(r)).toBeCloseTo((2 / 7) * 100);
});

test('Interval without intensity is grey and minimal', () => {
	const [r] = render([seg('interval', 60, null)]);
	expect(r.getAttribute('fill')).toBe('var(--step-rest)');
	expect(h(r)).toBe(10);
});

test('empty segments render no bars', () => {
	expect(render([])).toHaveLength(0);
});

test('Other step is grey', () => {
	// spec: workout-editor / Workout profile / Profile of an other step
	expect(render([seg('other', 60, 0.5)])[0].getAttribute('fill')).toBe('var(--step-other)');
});
