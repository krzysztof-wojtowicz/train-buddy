import { describe, expect, it } from 'vitest';
import type { LoadDay, LoadWeek, Sport } from './api';
import { familyLoads, formZone, weekChange } from './form';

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
	load: s.reduce((a, [, l]) => a + l, 0),
	sports: s.map(([sport_key, load]) => ({ sport_key, moving_time_s: 0, load }))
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
