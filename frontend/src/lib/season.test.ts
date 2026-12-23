import { expect, test } from 'vitest';
import type { SeasonEvent } from './api';
import { eventsOn, hoursToSeconds, isoYear, secondsToHours, topEvent } from './season';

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
	expect(eventsOn(all, '2027-06-26').map((e) => e.name)).toEqual(['Trip', 'Race']);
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

test('target hours convert to whole seconds and back', () => {
	// spec: season-plan / target entered as 1.5 h saved as 5400 s
	expect(hoursToSeconds('1.5')).toBe(5400);
	expect(hoursToSeconds('1,5')).toBe(5400);
	expect(hoursToSeconds('')).toBeNull();
	expect(hoursToSeconds('0')).toBeNull();
	expect(hoursToSeconds('abc')).toBeNull();
	expect(secondsToHours(5400)).toBe('1.5');
	expect(secondsToHours(null)).toBe('');
	expect(hoursToSeconds(' 2 ')).toBe(7200);
	expect(hoursToSeconds('-1')).toBeNull();
	expect(hoursToSeconds('0.0001')).toBeNull();
	expect(hoursToSeconds('Infinity')).toBeNull();
	expect(secondsToHours(1)).toBe('0');
});

test('isoYear follows the ISO week, not the calendar year', () => {
	// spec: design D5 year defaults to the ISO year of today
	expect(isoYear('2027-01-01')).toBe(2026);
	expect(isoYear('2026-12-31')).toBe(2026);
	expect(isoYear('2024-12-30')).toBe(2025);
	expect(isoYear('2027-06-01')).toBe(2027);
	expect(isoYear('2020-12-31')).toBe(2020); // 53-week year
	expect(isoYear('2021-01-03')).toBe(2020);
	expect(isoYear('2025-12-29')).toBe(2026);
});
