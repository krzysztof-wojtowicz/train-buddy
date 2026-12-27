import { describe, expect, it } from 'vitest';
import type { LoadDay, LoadWeek, Sport } from './api';
import {
	changeTone,
	sleepTone,
	hrvStatus,
	rhrTone,
	formZone,
	groupTotals,
	weekAgo,
	weekChange
} from './form';

const day = (date: string, ctl: number): LoadDay => ({
	date,
	load: 0,
	moving_time_s: 0,
	ctl,
	atl: ctl,
	tsb: 0,
	hrv: null,
	resting_hr: null,
	sleep_s: null
});

describe('weekChange', () => {
	it('spec: dashboard / Current form / Change against last week', () => {
		expect(weekChange([day('2026-01-01', 45.2), day('2026-01-08', 48.6)], 'ctl')).toBe(3);
	});
	it('spec: dashboard / Current form / No change', () => {
		expect(weekChange([day('2026-01-01', 60.4), day('2026-01-08', 60.6)], 'atl')).toBe(0);
	});
	it('spec: dashboard / Current form / No entry a week ago (matched by date, not index)', () => {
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
	it('spec: dashboard / Form zones / Zone boundaries', () => {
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
	it('spec: dashboard / Current form / Form zone (color token)', () => {
		expect(formZone(-12.6)).toEqual({ name: 'Optimal', color: '--success' });
	});
});

const sports = [
	{ key: 'run', family: 'run' },
	{ key: 'trail_run', family: 'run' },
	{ key: 'gym', family: 'gym' },
	{ key: 'swim', family: 'swim' },
	{ key: 'ride', family: 'ride' },
	{ key: 'ice_skating', family: 'winter' },
	{ key: 'nordic_ski', family: 'winter' }
] as Sport[];
const week = (s: [string, number][]): LoadWeek => ({
	week_start: '2026-01-05',
	moving_time_s: 0,
	distance_m: null,
	load: s.reduce((a, [, l]) => a + l, 0),
	sports: s.map(([sport_key, load]) => ({ sport_key, moving_time_s: 0, distance_m: null, load }))
});

const g = (r: ReturnType<typeof groupTotals>) => r.map((x) => [x.group, x.load]);
describe('groupTotals', () => {
	it('spec: dashboard / Week sport groups / Run and trail run together', () => {
		const r = groupTotals(
			week([
				['run', 50],
				['trail_run', 30]
			]),
			sports
		);
		expect(g(r)).toEqual([['all_run', 80]]);
	});
	it('spec: dashboard / Week sport groups / Orienteering on its own', () => {
		const r = groupTotals(
			week([
				['run', 60],
				['orienteering', 20]
			]),
			sports
		);
		expect(g(r)).toEqual([
			['all_run', 60],
			['orienteering', 20]
		]);
	});
	it('spec: dashboard / Week sport groups / Other sports', () => {
		const r = groupTotals(
			week([
				['gym', 10],
				['swim', 5]
			]),
			sports
		);
		expect(g(r)).toEqual([['other', 15]]);
	});
	it('spec: dashboard / Week sport groups / Winter sports', () => {
		const r = groupTotals(
			week([
				['ice_skating', 10],
				['nordic_ski', 20]
			]),
			sports
		);
		expect(g(r)).toEqual([['winter', 30]]);
	});
	it('spec: dashboard / Week sport groups / Segments by group', () => {
		const r = groupTotals(
			week([
				['run', 150],
				['trail_run', 30],
				['ride', 120]
			]),
			sports
		);
		expect(r.map((s) => [s.group, s.pct])).toEqual([
			['all_run', 60],
			['all_ride', 40]
		]);
	});
	it('puts padel and disc golf in their own groups and any ride family in All ride', () => {
		const r = groupTotals(
			week([
				['padel', 3],
				['disc_golf', 2],
				['indoor', 1]
			]),
			[...sports, { key: 'indoor', family: 'ride' } as Sport]
		);
		expect(g(r)).toEqual([
			['padel', 3],
			['disc_golf', 2],
			['all_ride', 1]
		]);
	});
	it('spec: dashboard / Week totals by sport / Distance by sport', () => {
		const w = week([
			['run', 10],
			['trail_run', 5],
			['ride', 5]
		]);
		[10000, 5000, 45000].forEach((d, i) => (w.sports[i].distance_m = d));
		expect(groupTotals(w, sports).map((x) => x.distance_m)).toEqual([15000, 45000]);
	});
	it('spec: dashboard / Week totals by sport / Sport without distance', () => {
		expect(groupTotals(week([['gym', 5]]), sports)[0].distance_m).toBeNull();
	});
	it('a week without load has no shares', () => {
		expect(groupTotals(week([['run', 0]]), sports)[0].pct).toBe(0);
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
	it('spec: dashboard / Colored form changes (form band boundaries and crossing)', () => {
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

describe('hrvStatus and rhrTone', () => {
	it('spec: dashboard / HRV status / Low HRV', () => {
		const range = { low: 46, high: 58 };
		expect(hrvStatus(41, range)).toEqual({ name: 'Low', color: '--warning' });
		expect(hrvStatus(60, range).name).toBe('High');
		expect(hrvStatus(52, range).name).toBe('Balanced');
		for (const edge of [46, 58]) expect(hrvStatus(edge, range).name).toBe('Balanced');
	});
	it('spec: dashboard / HRV status / No baseline yet', () => {
		expect(hrvStatus(50, null)).toEqual({ name: 'No baseline', color: '--muted' });
	});
	it('spec: dashboard / Recovery colors / Elevated resting heart rate', () => {
		expect(rhrTone(4)).toBe('--warning');
		expect(rhrTone(3)).toBe('--warning');
		expect(rhrTone(2)).toBe('--muted');
	});
});

it('spec: dashboard / Recovery colors / Sleep score bands', () => {
	expect([85, 80, 79, 60, 59].map(sleepTone)).toEqual([
		'--success',
		'--success',
		'--warning',
		'--warning',
		'--danger'
	]);
});
