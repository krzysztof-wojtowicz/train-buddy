import { expect, test } from 'vitest';
import {
	formatDistance,
	formatClock,
	formatDuration,
	formatElevation,
	formatLocalStart,
	formatPace,
	formatSpeed,
	splitUnit,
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

test.each([
	[59, '59 s'],
	[65 * 60, '1 h 5 min'],
	[10 * 3600, '10 h 0 min'],
	[25 * 60, '25 min']
])('formatDuration(%i) = %s', (s, out) => {
	// spec: activity-log / Activities screen / Browse the list (duration)
	expect(formatDuration(s)).toBe(out);
});

test('local start uses the stored offset, not the browser time zone', () => {
	// spec: activity-log / Activities screen / Browse the list (local date and time)
	const before = process.env.TZ;
	try {
		process.env.TZ = 'America/New_York';
		const a = formatLocalStart('2026-12-20T12:09:27Z', 3600);
		process.env.TZ = 'Asia/Tokyo';
		const b = formatLocalStart('2026-12-20T12:09:27Z', 3600);
		expect(a).toBe(b);
		expect(a).toContain('13:09');
		expect(a).toContain('20 Dec 2026');
	} finally {
		process.env.TZ = before;
	}
});

test.each([
	[0, '0:00'],
	[250, '4:10'],
	[3725, '1:02:05']
])('formatClock(%i) = %s', (s, out) => {
	// spec: activity-log / Stream charts synchronized with the map / Charts of available channels (axes)
	expect(formatClock(s)).toBe(out);
});

test('isoDate uses the local date, not UTC', async () => {
	// spec: dashboard / Default range (local today)
	const { isoDate } = await import('./locale');
	expect(isoDate(new Date(2026, 11, 20, 23, 30))).toBe('2026-12-20');
	expect(isoDate(new Date(2026, 0, 5, 0, 10))).toBe('2026-01-05');
});

test('formatWeekRange', async () => {
	// spec: dashboard / Weekly totals by sport / Recent weeks listed
	const { formatWeekRange } = await import('./locale');
	expect(formatWeekRange('2026-12-14')).toBe('14–20 Dec');
	expect(formatWeekRange('2026-12-28')).toBe('28 Dec – 3 Jan');
	expect(formatWeekRange('2026-03-30')).toBe('30 Mar – 5 Apr');
	expect(formatWeekRange('2024-02-26')).toBe('26 Feb – 3 Mar'); // leap year
});

test('splitUnit separates the number from its unit', () => {
	// spec: app-shell / Typography / Numbers align in columns
	expect(splitUnit('42.18 km')).toEqual(['42.18', 'km']);
	expect(splitUnit('1:32:05')).toEqual(['1:32:05', '']);
	expect(splitUnit('4:49 /km')).toEqual(['4:49', '/km']);
	expect(splitUnit('218 W')).toEqual(['218', 'W']);
	expect(splitUnit('-7')).toEqual(['-7', '']);
});

test('splitUnit edge cases', () => {
	// spec: app-shell / Typography / Numbers align in columns
	expect(splitUnit('')).toEqual(['', '']);
	expect(splitUnit('1 234 m')).toEqual(['1', '234 m']);
	expect(splitUnit('— ')).toEqual(['—', '']);
});
