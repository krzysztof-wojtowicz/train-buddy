import { expect, test } from 'vitest';
import {
	formatDistance,
	formatElevation,
	formatPace,
	formatSpeed,
	weekDays,
	weekStart
} from './locale';

test('week starts on Monday', () => {
	// spec: app-shell / English user interface / Week starts on Monday
	const sunday = new Date(2025, 0, 12);
	expect(weekStart(sunday).getDay()).toBe(1);
	expect(weekStart(sunday).getDate()).toBe(6);
	const days = weekDays(new Date(2025, 0, 8));
	expect(days.map((d) => d.getDay())).toEqual([1, 2, 3, 4, 5, 6, 0]);
});

test('metric units', () => {
	// spec: app-shell / English user interface / Metric units
	expect(formatDistance(850)).toBe('850 m');
	expect(formatDistance(10250)).toBe('10.3 km');
	expect(formatElevation(412.4)).toBe('412 m');
	expect(formatSpeed(10)).toBe('36.0 km/h');
	expect(formatPace(3.125)).toBe('5:20 min/km');
});

test.each([
	[new Date(2025, 0, 6), 6], // Monday stays
	[new Date(2025, 2, 31), 31], // Monday after Mar DST in many zones
	[new Date(2025, 0, 1), 30] // crosses year boundary (Wed -> Mon Dec 30)
])('week start edge %s', (d, day) => {
	// spec: app-shell / English user interface / Week starts on Monday
	expect(weekStart(d).getDate()).toBe(day);
	expect(weekDays(d)).toHaveLength(7);
});

test('format boundaries', () => {
	// spec: app-shell / English user interface / Metric units
	expect(formatDistance(0)).toBe('0 m');
	expect(formatDistance(999.4)).toBe('999 m');
	expect(formatDistance(1000)).toBe('1.0 km');
	expect(formatPace(1000 / 359.6)).toBe('6:00 min/km');
});
