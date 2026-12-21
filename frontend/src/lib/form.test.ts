import { describe, expect, it } from 'vitest';
import type { LoadDay, LoadWeek, Sport } from './api';
import { changeTone, familyLoads, formZone, weekAgo, weekChange } from './form';

const day = (date: string, ctl: number): LoadDay => ({
	date,
	load: 0,
	ctl,
	atl: ctl,
	tsb: 0,
	hrv: null,
	resting_hr: null,
	sleep_s: null
});

describe('weekChange', () => {
	it('spec: Change against last week', () => {
		expect(weekChange([day('2026-01-01', 45.2), day('2026-01-08', 48.6)], 'ctl')).toBe(3);
	});
	it('spec: No change', () => {
		expect(weekChange([day('2026-01-01', 60.4), day('2026-01-08', 60.6)], 'atl')).toBe(0);
	});
	it('spec: No entry a week ago (matched by date, not index)', () => {
		expect(
			weekChange([day('2026-01-02', 45), day('2026-01-07', 46), day('2026-01-08', 48)], 'ctl')
		).toBeNull();
		expect(weekChange([], 'ctl')).toBeNull();
	});
	it('negative change and a tiny drop is a plain 0, not -0', () => {
		expect(weekChange([day('2026-01-01', 50), day('2026-01-08', 46.6)], 'ctl')).toBe(-3);
		expect(weekChange([day('2026-01-01', 50), day('2026-01-08', 49.8)], 'ctl')).toBe(0);
	});
});

describe('formZone', () => {
	it('spec: Zone boundaries', () => {
		const names = [25, 20, 5, -10, -10.5, -30, -31].map((t) => formZone(t).name);
		expect(names).toEqual([
			'Transition',
			'Fresh',
			'Grey zone',
			'Grey zone',
			'Optimal',
			'Optimal',
			'High risk'
		]);
	});
	it('spec: Form zone color token', () => {
		expect(formZone(-12.6)).toEqual({ name: 'Optimal', color: '--success' });
	});
});

const sports = [
	{ key: 'run', family: 'run' },
	{ key: 'trail', family: 'run' },
	{ key: 'ride', family: 'ride' }
] as Sport[];
const week = (s: [string, number][]): LoadWeek => ({
	week_start: '2026-01-05',
	moving_time_s: 0,
	distance_m: null,
	load: s.reduce((a, [, l]) => a + l, 0),
	sports: s.map(([sport_key, load]) => ({ sport_key, moving_time_s: 0, distance_m: null, load }))
});

describe('familyLoads', () => {
	it('spec: Segments by family', () => {
		const r = familyLoads(
			week([
				['run', 150],
				['trail', 30],
				['ride', 120]
			]),
			sports
		);
		expect(r.map((s) => [s.family, s.pct])).toEqual([
			['run', 60],
			['ride', 40]
		]);
	});
	it('spec: Week without load', () => {
		expect(familyLoads(week([['run', 0]]), sports)).toEqual([]);
	});
	it('counts an unknown sport key as other', () => {
		const r = familyLoads(
			week([
				['ride', 50],
				['mystery', 50]
			]),
			sports
		);
		expect(r.map((s) => s.family)).toEqual(['ride', 'other']);
	});
});

describe('changeTone', () => {
	it('spec: dashboard / Colored form changes / Fitness rises', () =>
		expect(changeTone('ctl', 3, 0, 0)).toBe('--success'));
	it('spec: dashboard / Colored form changes / Fitness falls', () =>
		expect(changeTone('ctl', -2, 0, 0)).toBe('--danger'));
	it('spec: dashboard / Colored form changes / Fatigue ramps sharply', () =>
		expect(changeTone('atl', 12, 0, 0)).toBe('--warning'));
	it('spec: dashboard / Colored form changes / Fatigue rises moderately', () =>
		expect(changeTone('atl', 6, 0, 0)).toBe('--muted'));
	it('spec: dashboard / Colored form changes / Fatigue falls', () =>
		expect(changeTone('atl', -5, 0, 0)).toBe('--success'));
	it('spec: dashboard / Colored form changes / Form moves deeper into high risk', () =>
		expect(changeTone('tsb', -6, -38, -32)).toBe('--danger'));
	it('spec: dashboard / Colored form changes / Form recovers toward the band', () =>
		expect(changeTone('tsb', 8, -28, -36)).toBe('--success'));
	it('spec: dashboard / Colored form changes / Form moves further into transition', () =>
		expect(changeTone('tsb', 4, 26, 22)).toBe('--warning'));
	it('spec: dashboard / Colored form changes / Form moves inside the band', () =>
		expect(changeTone('tsb', 10, -5, -15)).toBe('--muted'));
	it('spec: dashboard / Colored form changes / Zero change', () => {
		for (const k of ['ctl', 'atl', 'tsb'] as const)
			expect(changeTone(k, 0, -40, -40)).toBe('--muted');
	});
});

describe('changeTone edges', () => {
	it('spec: Colored form changes (form band boundaries and crossing)', () => {
		expect(changeTone('tsb', 5, -30, -35)).toBe('--success'); // reaches band edge
		expect(changeTone('tsb', 5, 20, 15)).toBe('--muted'); // inside band, edge
		expect(changeTone('tsb', 5, 25, 20)).toBe('--warning'); // leaves band upward
		expect(changeTone('tsb', 65, 25, -40)).toBe('--success'); // crosses band, ends nearer
		expect(changeTone('tsb', -5, -35, -30)).toBe('--danger'); // leaves band downward
		expect(changeTone('atl', 9, 0, 0)).toBe('--muted');
	});
});

describe('weekAgo', () => {
	it('finds the entry by date', () => {
		expect(weekAgo([day('2026-01-01', 1), day('2026-01-08', 2)])?.ctl).toBe(1);
		expect(weekAgo([])).toBeUndefined();
		expect(weekAgo([day('2026-01-02', 1), day('2026-01-08', 2)])).toBeUndefined();
	});
});
