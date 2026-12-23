import { expect, test } from 'vitest';
import type { PlanWeek, SeasonEvent } from './api';
import { ribbons, sportSplit, targetLabel, timeBar, topEvent } from './season';

let n = 0;
const ev = (o: Partial<SeasonEvent>): SeasonEvent => ({
	id: ++n,
	type: 'other',
	name: 'e',
	start_date: '2027-01-01',
	end_date: '2027-01-01',
	priority: null,
	note: '',
	...o
});

test('Race over a trip: the race wins on shared days only', () => {
	// spec: season-plan / Event colors in the calendar / Race over a trip
	const trip = ev({ type: 'trip', name: 'Trip', start_date: '2027-06-21', end_date: '2027-06-27' });
	const race = ev({
		type: 'race',
		priority: 'B',
		name: 'Race',
		start_date: '2027-06-26',
		end_date: '2027-06-27'
	});
	const all = [trip, race];
	expect(topEvent(all, '2027-06-25')).toBe(trip);
	expect(topEvent(all, '2027-06-26')).toBe(race);
	expect(topEvent(all, '2027-06-27')).toBe(race);
	expect(topEvent(all, '2027-06-28')).toBeUndefined();
});

test('Two races on one day: race A beats race C', () => {
	// spec: season-plan / Event colors in the calendar / Two races on one day
	const c = ev({ type: 'race', priority: 'C', start_date: '2027-09-12', end_date: '2027-09-12' });
	const a = ev({ type: 'race', priority: 'A', start_date: '2027-09-12', end_date: '2027-09-12' });
	expect(topEvent([c, a], '2027-09-12')).toBe(a);
});

test('rank orders races, illness, camp, trip, other', () => {
	// spec: design D3 rank
	const d = { start_date: '2027-02-01', end_date: '2027-02-01' };
	const list = [
		ev({ ...d, type: 'other' }),
		ev({ ...d, type: 'trip' }),
		ev({ ...d, type: 'camp' }),
		ev({ ...d, type: 'illness' }),
		ev({ ...d, type: 'race', priority: 'C' }),
		ev({ ...d, type: 'race', priority: 'B' })
	];
	const order: string[] = [];
	let rest = list;
	while (rest.length) {
		const t = topEvent(rest, '2027-02-01')!;
		order.push(t.priority ?? t.type);
		rest = rest.filter((e) => e !== t);
	}
	expect(order).toEqual(['B', 'C', 'illness', 'camp', 'trip', 'other']);
});

test('ties go to the earlier start, then the lower id', () => {
	// spec: design D3 ties
	const late = ev({ type: 'trip', start_date: '2027-03-02', end_date: '2027-03-05' });
	const early = ev({ type: 'trip', start_date: '2027-03-01', end_date: '2027-03-05' });
	expect(topEvent([late, early], '2027-03-03')).toBe(early);
	const a = ev({ type: 'camp', start_date: '2027-03-01', end_date: '2027-03-05' });
	const b = ev({ type: 'camp', start_date: '2027-03-01', end_date: '2027-03-05' });
	expect(topEvent([b, a], '2027-03-03')).toBe(a);
});

test('Camp across weeks: one ribbon per week over the covered columns', () => {
	// spec: planner / Event ribbons / Camp across weeks
	const camp = ev({
		type: 'camp',
		name: 'Livigno',
		start_date: '2026-12-19',
		end_date: '2026-12-22'
	});
	expect(ribbons([camp], '2026-12-14')).toEqual([{ event: camp, start: 6, end: 7 }]);
	expect(ribbons([camp], '2026-12-21')).toEqual([{ event: camp, start: 1, end: 2 }]);
	expect(ribbons([camp], '2026-12-28')).toEqual([]);
});

test('Overlapping events share one line, the shortest drawn last', () => {
	// spec: planner / Ribbon layout / Overlapping events share a line
	const trip = ev({ type: 'trip', name: 'Trip', start_date: '2027-06-21', end_date: '2027-06-27' });
	const race = ev({
		type: 'race',
		name: 'Dycha',
		priority: 'B',
		start_date: '2027-06-27',
		end_date: '2027-06-27'
	});
	const other = ev({ name: 'Other', start_date: '2027-06-27', end_date: '2027-06-27' });
	const camp = ev({ type: 'camp', name: 'Camp', start_date: '2027-06-23', end_date: '2027-06-25' });
	expect(
		ribbons([other, race, camp, trip], '2027-06-21').map((r) => [r.event.name, r.start, r.end])
	).toEqual([
		['Trip', 1, 7],
		['Camp', 3, 5],
		['Dycha', 7, 7],
		['Other', 7, 7]
	]);
});

test('targetLabel and timeBar', () => {
	// spec: planner / Week summary and projected form / Time bar
	expect(targetLabel(18000)).toBe('5 h');
	expect(targetLabel(19800)).toBe('5 h 30 min');
	expect(targetLabel(1800)).toBe('30 min');
	expect(timeBar(3600, 10800, 18000)).toEqual({ planned: 60, done: 20 });
	expect(timeBar(20000, 10800, 18000).done).toBe(100);
	expect(timeBar(3600, 7200, null)).toEqual({ planned: 100, done: 50 });
	expect(timeBar(0, 0, null)).toEqual({ planned: 0, done: 0 });
});

test('Past compact header: sport split uses done time, later weeks planned time', () => {
	// spec: planner / Compact week header / Past compact header
	const sports = [
		{ family: 'ride', done_s: 10440, distance_m: null, load: 1, planned_s: 0 },
		{ family: 'run', done_s: 5700, distance_m: null, load: 1, planned_s: 3600 }
	];
	const week = { week_start: '2026-12-14', sports } as PlanWeek;
	const [ride] = sportSplit(week, '2026-12-14');
	expect(ride.fraction).toBeCloseTo(10440 / 16140);
	expect(sportSplit({ ...week, week_start: '2026-12-21' }, '2026-12-14')).toEqual([
		{ family: 'ride', fraction: 0 },
		{ family: 'run', fraction: 1 }
	]);
});

test('ribbons: week boundaries are exact and an event spanning the week fills it', () => {
	// spec: planner / Event ribbons
	const before = ev({ start_date: '2026-12-10', end_date: '2026-12-13' });
	const span = ev({ start_date: '2026-12-01', end_date: '2026-12-31' });
	const mon = ev({ start_date: '2026-12-21', end_date: '2026-12-21' });
	expect(ribbons([before], '2026-12-14')).toEqual([]);
	expect(ribbons([before, span, mon], '2026-12-14').map((r) => [r.start, r.end])).toEqual([[1, 7]]);
	expect(ribbons([], '2026-12-14')).toEqual([]);
});

test('sportSplit: a week without time has no split', () => {
	// spec: planner / Compact week header
	const week = { week_start: '2026-12-14', sports: [] } as unknown as PlanWeek;
	expect(sportSplit(week, '2026-12-14')).toEqual([]);
});

test.each([
	[0, '0 h'],
	[3600, '1 h'],
	[3660, '1 h 1 min'],
	[2700, '45 min'],
	[108000, '30 h']
])('targetLabel(%i) is %s', (s, label) => {
	// spec: planner / Week plan in the week header / Target hours and minutes
	expect(targetLabel(s)).toBe(label);
});

test('timeBar: zero or absent target falls back to the larger value, done over planned', () => {
	// spec: planner / Week summary and projected form / Time bar
	expect(timeBar(7200, 3600, 0)).toEqual({ planned: 50, done: 100 });
	expect(timeBar(0, 3600, 18000)).toEqual({ planned: 20, done: 0 });
});

test('ribbons: equal lengths keep race first, then lower id, regardless of input order', () => {
	// spec: planner / Ribbon layout / Overlapping events share a line
	const a = ev({
		id: 2,
		type: 'trip',
		name: 'T',
		start_date: '2027-06-21',
		end_date: '2027-06-22'
	});
	const b = ev({
		id: 1,
		type: 'trip',
		name: 'U',
		start_date: '2027-06-21',
		end_date: '2027-06-22'
	});
	const r = ev({
		id: 3,
		type: 'race',
		priority: 'C',
		name: 'R',
		start_date: '2027-06-22',
		end_date: '2027-06-23'
	});
	const names = (x: SeasonEvent[]) => ribbons(x, '2027-06-21').map((q) => q.event.name);
	expect(names([a, b, r])).toEqual(['R', 'U', 'T']);
	expect(names([r, b, a])).toEqual(['R', 'U', 'T']);
});
