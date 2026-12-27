import { expect, test } from 'vitest';
import type { Repeat, Step } from './api';
import {
	defaultKind,
	moveDown,
	moveTo,
	moveUp,
	newRepeat,
	newStep,
	paceToSpeed,
	speedToPace,
	summary,
	zoneLabel
} from './steps';

const st = (type: Step['type'], value = 600, target: Step['target'] = null): Step => ({
	kind: 'step',
	type,
	length: { unit: 's', value },
	target
});
const rep = (...steps: Step[]): Repeat => ({ kind: 'repeat', count: 3, steps });
const types = (l: (Step | Repeat)[]): string[] =>
	l.map((e) => (e.kind === 'repeat' ? `[${types(e.steps).join(',')}]` : e.type));

test('Collapsed summary text', () => {
	// spec: workout-editor / Step rows / Collapsed summary
	const s: Step = {
		...st('interval'),
		length: { unit: 'm', value: 1000 },
		target: { kind: 'pace', mode: 'absolute', low: 1000 / 210, high: null }
	};
	expect(summary(s, 'run')).toBe('Interval · 1 km · 3:30 /km');
});

test('Pace entry conversion', () => {
	// spec: workout-editor / Step targets in the builder / Pace entry
	expect(paceToSpeed('3:30', false)).toBeCloseTo(4.7619, 3);
	expect(speedToPace(paceToSpeed('3:30', false)!, false)).toBe('3:30');
	expect(paceToSpeed('x', false)).toBeNull();
});

test('Swim pace unit', () => {
	// spec: workout-editor / Step targets in the builder / Swim pace unit
	expect(paceToSpeed('1:40', true)).toBe(1);
	const s = st('interval', 100, { kind: 'pace', mode: 'absolute', low: 1, high: null });
	expect(summary(s, 'swim')).toContain('1:40 /100m');
});

test('Default target kind', () => {
	// spec: workout-editor / Step targets in the builder / Default target kind
	expect(defaultKind('ride')).toBe('power');
	expect(defaultKind('run')).toBe('pace');
	expect(defaultKind('swim')).toBe('pace');
	expect(defaultKind('other')).toBe('hr');
});

test('First step', () => {
	// spec: workout-editor / Adding steps and repeats / First step
	expect(newStep([])).toEqual(st('warmup', 900, { kind: 'hr', mode: 'zone', low: 1, high: null }));
});

test('Copy the previous step, also inside a trailing repeat', () => {
	// spec: workout-editor / Adding steps and repeats / Copy the previous step
	const hr: Step['target'] = { kind: 'hr', mode: 'zone', low: 1, high: null };
	const c = newStep([st('warmup', 900, hr)]);
	expect(c).toEqual(st('warmup', 900, hr));
	const inRepeat = newStep([st('warmup'), rep(st('interval', 180), st('rest', 120))]);
	expect(inRepeat).toEqual(st('rest', 120));
});

test('Add a repeat', () => {
	// spec: workout-editor / Adding steps and repeats / Add a repeat
	const r = newRepeat();
	expect(r.count).toBe(5);
	expect(types([r])).toEqual(['[interval,rest]']);
});

test('Move up by button into a repeat', () => {
	// spec: workout-editor / Reordering steps / Move up by button
	const l = [st('warmup'), rep(st('interval'), st('rest')), st('cooldown')];
	const r = moveUp(l, [2]);
	expect(types(r.items)).toEqual(['warmup', '[interval,rest,cooldown]']);
	expect(r.path).toEqual([1, 2]);
});

test('Moving out of a repeat at both edges', () => {
	// spec: workout-editor / Reordering steps / Move up by button
	const l = [st('warmup'), rep(st('interval'), st('rest'))];
	expect(types(moveUp(l, [1, 0]).items)).toEqual(['warmup', 'interval', '[rest]']);
	expect(types(moveDown(l, [1, 1]).items)).toEqual(['warmup', '[interval]', 'rest']);
	const down = moveDown([st('warmup'), rep(st('rest'))], [0]);
	expect(types(down.items)).toEqual(['[warmup,rest]']);
	// the only step of a repeat stays: an empty repeat is invalid
	expect(moveUp([rep(st('rest'))], [0, 0]).items).toEqual([rep(st('rest'))]);
});

test('Drag a repeat, repeats never enter repeats', () => {
	// spec: workout-editor / Reordering steps / Drag a repeat
	const l = [st('warmup'), rep(st('interval'), st('rest'))];
	expect(types(moveTo(l, [1], [0]).items)).toEqual(['[interval,rest]', 'warmup']);
	const two = [rep(st('rest')), rep(st('interval'))];
	expect(moveTo(two, [1], [0, 0]).items).toEqual(two);
	expect(types(moveUp(two, [1]).items)).toEqual(['[interval]', '[rest]']);
});

test('Edge cases: invalid pace, no-op moves, long durations, ranges', () => {
	expect(paceToSpeed('0:00', false)).toBeNull();
	expect(paceToSpeed('3:60', false)).toBeNull();
	expect(paceToSpeed('', true)).toBeNull();
	const l = [st('warmup'), st('rest')];
	expect(moveUp(l, [0]).items).toBe(l);
	expect(moveDown(l, [1]).items).toBe(l);
	expect(summary(st('rest', 5400), 'run')).toBe('Rest · 1 h 30 min');
	const z: Step['target'] = { kind: 'hr', mode: 'zone', low: 2, high: 3 };
	expect(summary(st('interval', 60, z), 'run')).toBe('Interval · 1 min · Z2-Z3 HR');
	const w: Step['target'] = { kind: 'power', mode: 'absolute', low: 250, high: 300 };
	expect(summary(st('interval', 60, w), 'ride')).toBe('Interval · 1 min · 250-300 W');
});

test('Moving the only step of a repeat into another repeat is a no-op', () => {
	// spec: workout-editor / Reordering steps (an empty repeat is invalid)
	const l = [rep(st('rest')), rep(st('interval'))];
	expect(moveTo(l, [0, 0], [1, 0]).items).toBe(l);
});

test('Lap length reads until lap', () => {
	// spec: workout-editor / Step length in the builder / Lap length
	const s: Step = { ...st('warmup'), length: { unit: 'lap', value: 600 } };
	expect(summary(s, 'run')).toBe('Warm up · 10 min until lap');
});

test('Zone labels show the bounds of each unit', () => {
	// spec: workout-editor / Zone picker / Pick a heart-rate zone
	expect(zoneLabel({ zone: 2, low: 158, high: 167 }, 'hr', 'run')).toBe('Z2 · 158-167 bpm');
	expect(zoneLabel({ zone: 7, low: 300, high: null }, 'power', 'ride')).toBe('Z7 · 300+ W');
	const fast = zoneLabel({ zone: 3, low: 1000 / 310, high: 1000 / 285 }, 'pace', 'run');
	expect(fast).toBe('Z3 · 5:10-4:45 /km');
	expect(zoneLabel({ zone: 1, low: 0, high: 1000 / 310 }, 'pace', 'run')).toBe('Z1 · >5:10 /km');
	expect(zoneLabel({ zone: 3, low: 1, high: 2 }, 'pace', 'swim')).toBe('Z3 · 1:40-0:50 /100m');
});
