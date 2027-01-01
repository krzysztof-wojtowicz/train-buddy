import { expect, test } from 'vitest';
import {
	bandRange,
	barRange,
	breaks,
	dayPad,
	dayStart,
	isolated,
	loadRange,
	paddedRange
} from './chart-scales';

test('single or equal wellness values get a non-zero range', () => {
	// Gaps in wellness (sparse data must not hang the chart)
	const [lo, hi] = paddedRange(null, 58, 58);
	expect(hi - lo).toBeGreaterThan(0);
	expect(paddedRange(null, 40, 60)).toEqual([40, 60]);
});

test('all-zero load still gets a non-zero range', () => {
	// spec: dashboard / Fitness chart
	expect(loadRange(null, 0, 0)).toEqual([0, 1]);
	expect(loadRange(null, 0, 50)).toEqual([0, 200]);
});

test('isolated values are the ones without a non-null neighbour', () => {
	// Gaps in wellness
	expect(isolated([null, 5, null, 6, 7, null, 8])).toEqual([1, 6]);
	expect(isolated([5, null])).toEqual([0]);
	expect(isolated([null, 5])).toEqual([1]);
	expect(isolated([5])).toEqual([0]);
	expect(isolated([null, null])).toEqual([]);
});

test('bar charts start at zero and pad the day axis', () => {
	// spec: health / Steps and floors chart cards / Steps bars
	expect(barRange(null, 0, 0)).toEqual([0, 1]);
	expect(barRange(null, 3, 100)[0]).toBe(0);
	expect(dayPad(null, 1000, 2000)).toEqual([1000 - 43200, 2000 + 43200]);
});

test.each([
	['data inside the band', 50, 60, [45, 70]],
	['data around the band', 40, 80, [40, 80]],
	['data above the band', 75, 90, [45, 90]],
	['data below the band', 20, 30, [20, 70]],
	['data across the top edge', 60, 72, [45, 72]]
])('the y range holds the whole normal band: %s', (_, min, max, range) => {
	// spec: health / Heart chart cards / HRV band
	expect(bandRange(min, max, { low: 45, high: 70 })).toEqual(range);
});

test('a band of zero width over equal values still has a span', () => {
	// spec: health / Heart chart cards / HRV band (edge: SD 0, without a band see above)
	expect(bandRange(50, 50, { low: 50, high: 50 })).toEqual([49, 51]);
});

test('each day label is under its bar, none after the range', () => {
	// spec: health / Metric cards (bar day labels)
	const xs = [21, 22, 23, 24, 25, 26, 27].map((d) => dayStart(`2026-12-${d}`));
	const [min, max] = dayPad(null, xs[0], xs[6]);
	// uPlot puts day ticks on local midnights
	const midnights = [21, 22, 23, 24, 25, 26, 27, 28].map((d) => +new Date(2026, 11, d) / 1000);
	expect(midnights.filter((t) => t >= min && t <= max)).toEqual(xs);
});

test('without any value the range is the band alone, not an axis from 0', () => {
	// spec: health / Heart chart cards / Missing days
	expect(bandRange(null, null, { low: 45, high: 70 })).toEqual([45, 70]);
});

test('readings up to 90 days apart are joined, longer breaks leave a gap', () => {
	const xs = ['2025-09-10', '2025-11-18', '2026-02-16', '2026-08-16', '2026-08-20'].map(dayStart);
	// spec: health / Gaps in VO2 max history / Days without a reading (69 and 90 days)
	expect(breaks(xs.slice(0, 3), [59, 58, 57], 90)).toEqual({ gaps: [], alone: [] });
	// spec: health / Gaps in VO2 max history / Long break (null: a day with the other sport only)
	expect(breaks(xs, [59, null, null, 58, 59], 90)).toEqual({ gaps: [[0, 3]], alone: [0] });
	// spec: health / Gaps in VO2 max history / Single reading
	expect(breaks(xs, [null, 58, null, null, null], 90)).toEqual({ gaps: [], alone: [1] });
	expect(breaks(xs, [null, null, null, null, null], 90)).toEqual({ gaps: [], alone: [] });
});
