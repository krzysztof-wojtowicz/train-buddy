import { expect, test } from 'vitest';
import type { PlanDay, PlanWeek, Sport } from './api';
import { calendarDays, monthMondays } from './calendar';

const sports = [
	{ key: 'Run', family: 'run' },
	{ key: 'Ride', family: 'ride' }
] as Sport[];
const act = (id: string, sport_key = 'Run') => ({
	id,
	name: `a${id}`,
	sport_key,
	moving_time_s: 1,
	load: 1,
	distance_m: null,
	rpe: null,
	feel: null,
	profile: [],
	plan_match: null
});
const wo = (status: string, sport_key = 'Run', activity: unknown = null) =>
	({ name: `w-${status}`, sport_key, status, activity }) as never;
const day = (date: string, over: Partial<PlanDay> = {}): PlanDay =>
	({ date, workouts: [], unplanned: [], ...over }) as PlanDay;
const week = (days: PlanDay[]) => ({ days }) as PlanWeek;
const cell = (days: PlanDay[], date: string) =>
	calendarDays([week(days)], '2026-12-01', '2026-12-21', sports).find((c) => c.date === date)!;

test('spec: dashboard / Month calendar / Current month by default', () => {
	const cells = calendarDays([], '2026-12-01', '2026-12-21', sports);
	expect(cells[0]).toMatchObject({ date: '2026-11-30', inMonth: false });
	expect(cells.length).toBe(42);
	expect(cells.filter((c) => c.today).map((c) => c.date)).toEqual(['2026-12-21']);
});

test('spec: dashboard / Month calendar / Fixed number of weeks', () => {
	for (const m of ['2027-02-01', '2027-05-01'])
		expect(calendarDays([], m, '2026-12-21', sports).length).toBe(42);
});

test('spec: dashboard / Calendar day dots / Done and planned days', () => {
	const days = [
		day('2026-12-20', { unplanned: [act('1')] }),
		day('2026-12-23', { workouts: [wo('planned', 'Ride')] })
	];
	expect(cell(days, '2026-12-20').dots).toEqual([{ family: 'run', kind: 'done', name: 'a1' }]);
	expect(cell(days, '2026-12-23').dots).toMatchObject([{ family: 'ride', kind: 'planned' }]);
});

test('spec: dashboard / Calendar day dots / Fulfilled plan shows once', () => {
	const c = cell([day('2026-12-18', { workouts: [wo('done', 'Run', act('2'))] })], '2026-12-18');
	expect(c.dots).toEqual([{ family: 'run', kind: 'done', name: 'a2' }]);
});

test('spec: dashboard / Calendar day dots / Skipped workout', () => {
	expect(cell([day('2026-12-15', { workouts: [wo('skipped')] })], '2026-12-15').dots[0].kind).toBe(
		'skipped'
	);
});

test('spec: dashboard / Calendar week links / Press an empty day', () => {
	// each row of 7 cells starts on the Monday its link opens
	const cells = calendarDays([], '2026-12-01', '2026-12-21', sports);
	monthMondays('2026-12-01').forEach((monday, i) => expect(cells[7 * i].date).toBe(monday));
});

test('several activities keep all dots', () => {
	const c = cell(
		[day('2026-12-20', { unplanned: [act('1'), act('2'), act('3'), act('4')] })],
		'2026-12-20'
	);
	expect(c.dots.length).toBe(4);
});

test('spec: dashboard / Calendar day dots / Single entry shows only its dot', () => {
	const c = cell([day('2026-12-20', { unplanned: [act('7', 'Ride')] })], '2026-12-20');
	expect(c.dots).toMatchObject([{ family: 'ride', kind: 'done' }]);
});
