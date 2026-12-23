import { expect, test } from 'vitest';
import { barRange, dayPad, isolated, loadRange, paddedRange } from './chart-scales';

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
