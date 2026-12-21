import { expect, test } from 'vitest';
import {
	averageOf,
	distanceAxis,
	formatValue,
	mainSeries,
	metricSeries,
	movingTime,
	positionAt,
	smoothTrack,
	timeAxis,
	trackCoords
} from './streams';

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

test('main series offers only channels with data, in fixed order', () => {
	// spec: activity-analysis / Combined stream chart / Ride with all channels
	const series = mainSeries(ride, 'ride');
	expect(series.map((s) => s.label)).toEqual(['Heart rate', 'Speed', 'Power']);
	expect(series[1].values).toEqual([18, expect.closeTo(3.6), expect.closeTo(14.4)]);
	const all = {
		sample_count: 1,
		channels: { altitude: [1], watts: [1], velocity: [1], heartrate: [1] }
	};
	expect(mainSeries(all, 'ride').map((s) => s.key)).toEqual([
		'heartrate',
		'velocity',
		'watts',
		'altitude'
	]);
});

test('pace for run family drops near-standstill samples', () => {
	// spec: activity-analysis / Combined stream chart / Pace for a run
	const pace = mainSeries(ride, 'run').find((s) => s.key === 'velocity')!;
	expect(pace.label).toBe('Pace');
	expect(pace.values).toEqual([200, null, 250]); // 1.0 m/s (16:40/km) dropped
});

test('all-null channel is not offered and missing time falls back to index', () => {
	// spec: activity-analysis / Combined stream chart / Metric without channel not offered
	const s = { sample_count: 2, channels: { watts: [null, null], altitude: [100, 101] } };
	expect(timeAxis(s)).toEqual([0, 1]);
	expect(mainSeries(s, 'ride').map((x) => x.key)).toEqual(['altitude']);
});

test('run cadence is doubled, ride cadence is not', () => {
	// spec: activity-analysis / Per-metric charts / Run with running dynamics (cadence)
	const s = { sample_count: 2, channels: { cadence: [85, null] } };
	expect(metricSeries(s, 'run')[0]).toMatchObject({ unit: 'spm', values: [170, null] });
	expect(metricSeries(s, 'ride')[0]).toMatchObject({ unit: 'rpm', values: [85, null] });
});

test('running dynamics are converted for display', () => {
	// spec: activity-analysis / Per-metric charts / Run with running dynamics (units)
	const s = {
		sample_count: 1,
		channels: {
			stance_time: [244],
			stance_balance: [49.5],
			vertical_oscillation: [85],
			vertical_ratio: [8.1],
			step_length: [1230]
		}
	};
	const out = metricSeries(s, 'run');
	expect(out.map((x) => [x.unit, x.values[0]])).toEqual([
		['ms', 244],
		['% L', 49.5],
		['cm', 8.5],
		['%', 8.1],
		['m', 1.23]
	]);
});

test('ride without dynamics offers cadence only; nothing without channels', () => {
	// spec: activity-analysis / Per-metric charts / Ride shows cadence only, Nothing to show
	const r = { sample_count: 1, channels: { cadence: [90], velocity: [8], grade: [3] } };
	expect(metricSeries(r, 'ride').map((x) => x.key)).toEqual(['cadence']);
	expect(metricSeries({ sample_count: 1, channels: { time: [0] } }, 'run')).toEqual([]);
});

test('GAP of flat ground equals pace, uphill is faster, downhill slower', () => {
	// spec: activity-analysis / Per-metric charts / Run with running dynamics (GAP)
	const s = { sample_count: 4, channels: { velocity: [4, 4, 4, 1], grade: [0, 10, -10, 40] } };
	const gap = metricSeries(s, 'run').find((x) => x.key === 'gap')!;
	expect(gap.values[0]).toBeCloseTo(250);
	expect(gap.values[1]!).toBeLessThan(250);
	expect(gap.values[2]!).toBeGreaterThan(250); // steep downhill costs less, so flat equivalent is slower
	expect(gap.values[3]).toBeNull(); // standstill is dropped by raw speed, as for plain pace
	expect(metricSeries(s, 'ride').some((x) => x.key === 'gap')).toBe(false);
});

test('distance axis in km, absent without a distance channel', () => {
	// spec: activity-analysis / Time or distance axis / Switch to distance, No distance channel
	expect(distanceAxis({ sample_count: 3, channels: { distance: [0, null, 2500] } })).toEqual([
		0, 0, 2.5
	]);
	expect(distanceAxis(ride)).toBeNull();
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
	// spec: activity-analysis / Charts synchronized with the map / Hover synchronizes charts and map (data)
	expect(positionAt(ride, 0)).toEqual([21.0, 52.1]);
	expect(positionAt(ride, 1)).toBeNull(); // gap
	expect(positionAt(ride, 9)).toBeNull();
});

test('paused periods cut out', () => {
	// spec: activity-analysis / Time or distance axis / Paused periods cut out
	const time = [0, 1, 2, 902, 903, 908, 909];
	expect(movingTime(time)).toEqual([0, 1, 2, 3, 4, 9, 10]); // 15 min pause cut, 5 s gap kept
	expect(timeAxis({ sample_count: 7, channels: { time } })).toEqual([0, 1, 2, 3, 4, 9, 10]);
});

test('missing time samples advance by one second', () => {
	// spec: activity-analysis / Time or distance axis / Paused periods cut out (edge)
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

test('GAP matches the Minetti 2002 polynomial at +10% and -10%', () => {
	// spec: activity-analysis / Per-metric charts / Run with running dynamics (GAP, absolute values)
	// C(0.1)=5.968214, C(-0.1)=2.151706, C(0)=3.6 (J/kg/m); gap = 1000 / (4 * C(i) / 3.6)
	const s = { sample_count: 4, channels: { velocity: [4, 4, 4, 1], grade: [0, 10, -10, 40] } };
	const gap = metricSeries(s, 'run').find((x) => x.key === 'gap')!;
	expect(gap.values[0]).toBe(250);
	expect(gap.values[1]).toBeCloseTo(150.8, 1);
	expect(gap.values[2]).toBeCloseTo(418.27, 1);
});

test('GAP is null for missing or near-standstill samples and clamps extreme grades', () => {
	// spec: activity-analysis / Per-metric charts / Run with running dynamics (GAP, edge)
	const s = {
		sample_count: 5,
		channels: { velocity: [4, null, 1, 4, 4], grade: [null, 5, 0, 100, 45] }
	};
	const gap = metricSeries(s, 'run').find((x) => x.key === 'gap')!;
	expect(gap.values.slice(0, 3)).toEqual([null, null, null]);
	expect(gap.values[3]).toBe(gap.values[4]);
	// GAP is not offered when every sample lacks grade
	const none = { sample_count: 1, channels: { velocity: [4], grade: [null] } };
	expect(metricSeries(none, 'run')).toEqual([]);
});

test('null running dynamics samples stay null after conversion', () => {
	// spec: activity-analysis / Per-metric charts / Run with running dynamics (units, edge)
	const s = {
		sample_count: 2,
		channels: { vertical_oscillation: [null, 90], step_length: [1000, null] }
	};
	const out = metricSeries(s, 'run');
	expect(out.map((x) => x.values)).toEqual([
		[null, 9],
		[1, null]
	]);
});

test('GAP headline uses the source average, falling back to the sample mean', () => {
	// spec: activity-analysis / Per-metric charts / Run with running dynamics (GAP headline, fallback)
	const gap = { key: 'gap', label: 'GAP', unit: 'min/km', values: [300, null, 200] };
	expect(averageOf(gap, 4)).toBe(250);
	expect(averageOf(gap, null)).toBe(250);
	expect(averageOf(gap, 0)).toBe(250);
	expect(averageOf({ ...gap, values: [null] }, null)).toBeNull();
	expect(formatValue(gap, 300)).toBe('5:00');
	expect(formatValue(gap, null)).toBe('–');
});
