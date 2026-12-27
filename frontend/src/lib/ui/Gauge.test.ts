import { afterEach, expect, test } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { bandPosition } from '#lib/form.js';
import Gauge from './Gauge.svelte';

let m: object;
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
});
const render = (props: {
	label: string;
	value: number | null;
	caption?: string;
	tone?: string;
	note?: string;
	limits?: number[] | null;
}) => {
	m = mount(Gauge, { target: document.body, props });
	flushSync();
};
const meter = () => document.querySelector('[role=meter]')!;
const fill = () => document.querySelector<SVGPathElement>('.fill')!;
const pointer = () => document.querySelector<SVGElement>('.pointer')!;
const shown = () => document.body.textContent.replace(/\s+/g, ' ').trim();
const LIMITS = [40.5, 44, 48.3, 54];

test('Ready: the arc is filled to the score in the level color', () => {
	// spec: readiness / Readiness gauge / Ready
	render({ label: 'Readiness', value: 79, caption: 'Ready', tone: '--success' });
	expect(fill().getAttribute('stroke-dasharray')).toBe('79 100');
	expect(fill().style.stroke).toBe('var(--success)');
	expect(shown()).toBe('79 Ready');
});

test('Very low and provisional', () => {
	// spec: readiness / Readiness gauge / Very low
	render({
		label: 'Readiness',
		value: 18,
		caption: 'Very low',
		tone: '--danger',
		note: 'Provisional'
	});
	expect(fill().getAttribute('stroke-dasharray')).toBe('18 100');
	expect(fill().style.stroke).toBe('var(--danger)');
	expect(shown()).toBe('18 Very low Provisional');
});

test('No score: an empty arc and a dash', () => {
	// spec: readiness / Readiness gauge / No score
	render({ label: 'Readiness', value: null });
	expect(fill().getAttribute('stroke-dasharray')).toBe('0 100');
	expect(shown()).toBe('–');
	expect(meter().getAttribute('aria-valuetext')).toBe('No score');
});

test('a screen reader reads the score out of 100 and the level', () => {
	// spec: readiness / Readiness gauge / Screen reader
	render({ label: 'Readiness', value: 79, caption: 'Ready', tone: '--success' });
	expect(meter().getAttribute('aria-label')).toBe('Readiness');
	expect(meter().getAttribute('aria-valuenow')).toBe('79');
	expect(meter().getAttribute('aria-valuemax')).toBe('100');
	expect(meter().getAttribute('aria-valuetext')).toBe('79 out of 100, Ready');
});

test('Pointer: 52 is past the middle of the blue arc', () => {
	// spec: health / VO2 max gauge / Pointer
	render({
		label: 'Running VO2 max',
		value: 52,
		caption: 'Excellent',
		tone: '--rating-4',
		limits: LIMITS
	});
	const at = bandPosition(52, LIMITS);
	expect(at).toBeGreaterThan(0.7); // the blue arc is 0.6 to 0.8
	expect(at).toBeLessThan(0.8);
	expect(pointer().style.transform).toBe(`rotate(${150 + 240 * at}deg)`);
	expect(document.querySelectorAll('.band')).toHaveLength(5);
	expect(shown()).toBe('52 Excellent');
	expect(meter().getAttribute('aria-valuetext')).toBe('52, Excellent');
});

test('a value beyond the scale stays at the end of the purple arc', () => {
	// spec: health / VO2 max gauge / Value beyond the scale
	render({ label: 'VO2 max', value: 75, caption: 'Superior', tone: '--rating-5', limits: LIMITS });
	expect(pointer().style.transform).toBe('rotate(390deg)');
	expect(bandPosition(10, LIMITS)).toBe(0);
	// the spoken range ends where the arcs end
	expect(meter().getAttribute('aria-valuenow')).toBe('64');
	expect(meter().getAttribute('aria-valuemax')).toBe('64');
	// a limit belongs to the band it opens
	expect(LIMITS.map((l) => bandPosition(l, LIMITS))).toEqual([0.2, 0.4, 0.6, 0.8]);
});

test('without limits there are no arcs, and one decimal is kept', () => {
	// spec: health / VO2 max gauge / No athlete profile
	render({ label: 'VO2 max', value: 53.6, limits: null });
	expect(document.querySelector('svg, [role=meter]')).toBeNull();
	expect(shown()).toBe('53.6');
});
