import { expect, test } from 'vitest';
import type { StatsWeek } from './api';
import {
	compliancePct,
	complianceTone,
	heatLevel,
	heatPct,
	hm,
	hms,
	presetRange,
	splitTotals
} from './stats';

test.each([
	['2027-01-03', '2026-12-28'], // across the year
	['2027-03-31', '2027-03-25'], // across the DST change
	['2028-03-02', '2028-02-25'] // across a leap day
])('7 days ending %s start on %s', (today, from) => {
	// spec: stats / Stats screen range / Default range
	expect(presetRange(7, today)).toEqual({ from, to: today });
});

test('default range is the last 7 days ending today', () => {
	// spec: stats / Stats screen range / Default range
	expect(presetRange(7, '2026-12-23')).toEqual({ from: '2026-12-17', to: '2026-12-23' });
	expect(presetRange(90, '2026-12-23').from).toBe('2026-09-25');
	expect(presetRange(365, '2026-12-23').from).toBe('2025-12-24');
});

test('heat tint grows from 10 to 60 percent of the column maximum', () => {
	// spec: stats / Zone heat cells / Strongest cell
	expect([heatPct(0, 100), heatPct(50, 100), heatPct(100, 100), heatPct(5, 0)]).toEqual([
		10, 35, 60, 10
	]);
});

test('compliance colors by the share of planned workouts done', () => {
	// spec: stats / Weekly table / Compliance colors
	const w = (done: number, planned: number) => ({ plan: { planned, done } }) as StatsWeek;
	const pct = [w(19, 20), w(4, 5), w(1, 2)].map((x) => compliancePct(x)!);
	expect(pct).toEqual([95, 80, 50]);
	expect(pct.map(complianceTone)).toEqual(['--success', '--warning', '--danger']);
	expect(compliancePct({ plan: null } as StatsWeek)).toBeNull();
});

test('split shares by time, longest first', () => {
	// spec: stats / Sport split / Two groups
	const g = (group: string, h: number, d: number | null) => ({
		group,
		moving_time_s: h * 3600,
		sessions: 1,
		distance_m: d
	});
	const weeks = [{ groups: [g('all_run', 15, 100), g('all_ride', 30, null)] }] as StatsWeek[];
	const rows = splitTotals(weeks);
	expect(rows.map((r) => [r.group, Math.round(r.pct)])).toEqual([
		['all_ride', 67],
		['all_run', 33]
	]);
	expect(rows[0].distance_m).toBeNull(); // spec: stats / Sport split / Group without distance
});

test('hms formats h:mm:ss', () => {
	// spec: stats / Zone heat cells / Seconds in zone cells
	expect([hms(3909), hms(59), hms(0)]).toEqual(['1:05:09', '0:00:59', '–']);
});

test('hm formats h:mm', () => {
	expect([hm(5400), hm(0)]).toEqual(['1:30', '–']);
});

test('compliance tone thresholds are inclusive and a plan of no workouts has no percentage', () => {
	// spec: stats / Weekly table / Compliance colors
	expect([90, 89, 70, 69].map(complianceTone)).toEqual([
		'--success',
		'--warning',
		'--warning',
		'--danger'
	]);
	expect(compliancePct({ plan: { planned: 0, done: 0 } } as StatsWeek)).toBeNull();
});

test('heatmap square strength grows in five steps', () => {
	// spec: stats / Training heatmap / Square strength
	expect([0, 30, 90, 91, 200].map((min) => heatLevel(min * 60))).toEqual([0, 1, 2, 3, 4]);
	// both sides of every step
	const edges = [1, 2700, 2701, 5400, 5401, 9000, 9001];
	expect(edges.map(heatLevel)).toEqual([1, 1, 2, 2, 3, 3, 4]);
});
