import { expect, test } from 'vitest';
import { chartSeries, movingTime, positionAt, smoothTrack, trackCoords } from './streams';

const ride = {
	sample_count: 3,
	channels: {
		time: [0, 1, 2],
		heartrate: [120, null, 122],
		watts: [200, 210, 220],
		velocity: [5, 1.0, 4],
		lat: [52.1, null, 52.3],
		lng: [21.0, 21.1, 20.9]
	}
};

test('charts of available channels', () => {
	// spec: activity-log / Stream charts synchronized with the map / Charts of available channels
	const { x, series } = chartSeries(ride, 'ride');
	expect(x).toEqual([0, 1, 2]);
	expect(series.map((s) => s.label)).toEqual(['Heart rate', 'Power', 'Speed']);
	expect(series[0].values).toEqual([120, null, 122]);
	expect(series[2].values).toEqual([18, expect.closeTo(3.6), expect.closeTo(14.4)]);
});

test('pace for running sports drops near-standstill samples', () => {
	// spec: activity-log / Activity detail screen / Pace for running sports (charts)
	const pace = chartSeries(ride, 'run').series.find((s) => s.key === 'velocity')!;
	expect(pace.label).toBe('Pace');
	expect(pace.values).toEqual([200, null, 250]); // 1.0 m/s (16:40/km) dropped
});

test('all-null channel is not charted and missing time falls back to index', () => {
	// spec: activity-log / Stream charts synchronized with the map / Charts of available channels (edge)
	const { x, series } = chartSeries(
		{ sample_count: 2, channels: { cadence: [null, null], altitude: [100, 101] } },
		'ride'
	);
	expect(x).toEqual([0, 1]);
	expect(series.map((s) => s.key)).toEqual(['altitude']);
});

test('track skips gaps and computes bounds', () => {
	// spec: activity-log / Map of the track / Activity with GPS (data)
	expect(trackCoords(ride)).toEqual({
		coords: [
			[21.0, 52.1],
			[20.9, 52.3]
		],
		bounds: [
			[20.9, 52.1],
			[21.0, 52.3]
		]
	});
});

test('no position channel means no track', () => {
	// spec: activity-log / Map of the track / Activity without GPS (data)
	expect(trackCoords({ sample_count: 2, channels: { time: [0, 1] } })).toBeNull();
});

test('position at cursor index', () => {
	// spec: activity-log / Stream charts synchronized with the map / Hover synchronizes map (data)
	expect(positionAt(ride, 0)).toEqual([21.0, 52.1]);
	expect(positionAt(ride, 1)).toBeNull(); // gap
	expect(positionAt(ride, 9)).toBeNull();
});

test('paused periods cut out', () => {
	// spec: activity-log / Stream charts synchronized with the map / Paused periods cut out
	const time = [0, 1, 2, 902, 903, 908, 909];
	expect(movingTime(time)).toEqual([0, 1, 2, 3, 4, 9, 10]); // 15 min pause cut, 5 s gap kept
	const { x } = chartSeries({ sample_count: 7, channels: { time, heartrate: time } }, 'run');
	expect(x).toEqual([0, 1, 2, 3, 4, 9, 10]);
});

test('missing time samples advance by one second', () => {
	// spec: activity-log / Stream charts synchronized with the map / Paused periods cut out (edge)
	expect(movingTime([null, 5, null, 7])).toEqual([0, 1, 2, 4]);
});

test('smoothTrack keeps the ends and the length and averages a zig-zag', () => {
	// spec: activity-log / Map of the track (smoothed track)
	const zig: [number, number][] = [0, 1, 0, 1, 0, 1, 0].map((y, x) => [x, y]);
	const out = smoothTrack(zig, 5);
	expect(out).toHaveLength(7);
	expect(out[0]).toEqual(zig[0]);
	expect(out[6]).toEqual(zig[6]);
	expect(out[3][1]).toBeCloseTo(3 / 5);
	expect(Math.abs(out[2][1] - 0.5)).toBeLessThan(0.5);
});

test.each([[0], [1], [2]])('smoothTrack of %i points is unchanged', (n) => {
	// spec: activity-log / Map of the track (smoothed track, edge: too short to smooth)
	const c: [number, number][] = Array.from({ length: n }, (_, i) => [i, i * i]);
	expect(smoothTrack(c, 5)).toEqual(c);
});
