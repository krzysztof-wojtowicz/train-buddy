import { expect, test } from 'vitest';
import {
	averageOf,
	distanceAxis,
	formatValue,
	mainSeries,
	band,
	metricSeries,
	movingTime,
	positionAt,
	smoothTrack,
	timeAxis,
	trackCoords,
	trackGradient,
	trackRamp,
	STANDSTILL,
	rampColor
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
	expect(out.at(-1)!.label).toBe('Stride length');
});

test('ride offers cadence only even with running dynamics channels; nothing without channels', () => {
	// spec: activity-analysis / Per-metric charts / Ride shows cadence only, Nothing to show
	const r = {
		sample_count: 1,
		channels: { cadence: [90], velocity: [8], grade: [3], step_length: [1000], stance_time: [250] }
	};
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
		index: [0, 2],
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
	const gap = {
		key: 'gap',
		label: 'GAP',
		unit: 'min/km',
		values: [300, null, 200],
		color: '--metric-speed',
		draw: 'line' as const
	};
	expect(averageOf(gap, 4)).toBe(250);
	expect(averageOf(gap, null)).toBe(250);
	expect(averageOf(gap, 0)).toBe(250);
	expect(averageOf({ ...gap, values: [null] }, null)).toBeNull();
	expect(formatValue(gap, 300)).toBe('5:00');
	expect(formatValue(gap, null)).toBe('–');
});

test('metric series carry a color and a draw style', () => {
	// spec: activity-analysis / Per-metric chart style / Dots and lines
	const s = {
		sample_count: 1,
		channels: { cadence: [85], velocity: [3], grade: [0], step_length: [1200], stance_time: [240] }
	};
	const by = Object.fromEntries(metricSeries(s, 'run').map((x) => [x.key, [x.color, x.draw]]));
	expect(by).toEqual({
		cadence: ['--metric-cadence', 'dots'],
		gap: ['--metric-speed', 'line'],
		stance_time: ['--accent', 'dots'],
		step_length: ['--metric-stride', 'dots']
	});
});

test.each([
	['stance_time', [210, 230, 260, 300, 320], ['excellent', 'good', 'average', 'fair', 'poor']],
	[
		'vertical_oscillation',
		[6.4, 8.2, 9.7, 9.8, 11.5],
		['good', 'average', 'average', 'fair', 'fair']
	],
	['vertical_ratio', [6.0, 7.4, 8.6, 10.1, 10.2], ['excellent', 'good', 'average', 'fair', 'poor']],
	['stance_balance', [50.0, 48.5, 53.0], ['average', 'fair', 'poor']]
])('bands of %s', (key, values, expected) => {
	// spec: activity-analysis / Running dynamics quality bands / Ground contact time bands; Vertical oscillation and ratio bands / Band limits, Vertical ratio bands; Ground contact balance bands / Balance bands
	expect(values.map((v) => band(key, v))).toEqual(expected);
});

test('band of a missing sample or an unbanded metric is null', () => {
	// spec: activity-analysis / Running dynamics quality bands (edge)
	expect([band('stance_time', null), band('cadence', 170)]).toEqual([null, null]);
});

test.each([
	['stance_time', [217.9, 218, 248, 249, 277, 278, 308, 308.1]],
	['vertical_oscillation', [6.3, 6.4, 8.1, 8.2, 9.7, 9.8, 11.5, 11.6]],
	['vertical_ratio', [6.0, 6.1, 7.4, 7.5, 8.6, 8.7, 10.1, 10.2]]
])(
	'exact band edges of %s: lower edge belongs to the worse band, upper fair limit is inclusive',
	(key, v) => {
		// spec: activity-analysis / Running dynamics quality bands; Vertical oscillation and ratio bands (edge)
		expect(v.map((x) => band(key, x))).toEqual([
			'excellent',
			'good',
			'good',
			'average',
			'average',
			'fair',
			'fair',
			'poor'
		]);
	}
);

test('balance bands are symmetric around 50 at the exact edges', () => {
	// spec: activity-analysis / Ground contact balance bands (edge)
	const v = [47.8, 47.9, 49.2, 49.3, 50.7, 50.8, 52.2, 52.3];
	expect(v.map((x) => band('stance_balance', x))).toEqual([
		'poor',
		'fair',
		'fair',
		'average',
		'average',
		'fair',
		'fair',
		'poor'
	]);
});

// 101 points along one meridian, evenly spaced
const line = Array.from({ length: 101 }, (_, i): [number, number] => [21, 52 + i / 10000]);

test('the ramp runs between the 5th and 95th percentile, fast is high', () => {
	// spec: activity-log / Track coloring / Color by pace
	// m/s: a run that speeds up, so the pace gets lower along the track
	const speed = line.map((_, i) => 2.5 + i / 100);
	const r = trackRamp(line, speed)!;
	expect(r.low).toBeCloseTo(2.55);
	expect(r.high).toBeCloseTo(3.45);
	expect(r.stops.length).toBeLessThanOrEqual(64);
	expect(r.stops[0]).toEqual([0, 0]);
	expect(r.stops.at(-1)).toEqual([1, 1]);
	expect(r.stops.every(([p], i) => i === 0 || p > r.stops[i - 1][0])).toBe(true);
});

test('a stop does not flatten the ramp', () => {
	// spec: activity-log / Track coloring / A stop does not flatten the colors
	// a run around 5:00 per km, with 60 standing samples at one spot
	const coords = [...line.slice(0, 50), ...Array<[number, number]>(60).fill(line[50])];
	coords.push(...line.slice(50));
	const speed = coords.map((c, i) => (i >= 50 && i < 110 ? 0 : 3.2 + (c[1] - 52) * 20));
	const r = trackRamp(coords, speed, STANDSTILL)!;
	expect(r.low).toBeGreaterThan(3);
	const t = r.stops.map(([, v]) => v);
	expect(Math.max(...t) - Math.min(...t)).toBe(1);
});

test('gaps take the neighbouring value, no values give no ramp', () => {
	// spec: activity-log / Track coloring / Color by heart rate
	const hr = line.map((_, i) => (i < 10 || (i > 40 && i < 60) ? null : i < 50 ? 120 : 170));
	const r = trackRamp(line, hr)!;
	expect([r.low, r.high]).toEqual([120, 170]);
	expect(r.stops[0]).toEqual([0, 0]);
	expect(r.stops.at(-1)).toEqual([1, 1]);
	expect(r.stops.every(([, t]) => Number.isFinite(t))).toBe(true);
	expect(
		trackRamp(
			line,
			line.map(() => null)
		)
	).toBeNull();
});

test('ramp colors go from low over the middle to high', () => {
	// spec: activity-log / Track coloring / Color by heart rate
	const c = ['#000000', '#808080', '#ff0000'] as const;
	expect(rampColor(0, c)).toBe('#000000');
	expect(rampColor(0.5, c)).toBe('#808080');
	expect(rampColor(1, c)).toBe('#ff0000');
	expect(rampColor(0.25, c)).toBe('#404040');
});

test('the gradient is transparent past the drawing progress', () => {
	// spec: activity-log / Track draws itself / Open an activity
	const stops: [number, string][] = [
		[0, '#111111'],
		[0.5, '#222222'],
		[1, '#333333']
	];
	const head = ['interpolate', ['linear'], ['line-progress']];
	expect(trackGradient(stops, 0)).toEqual([...head, 0, 'transparent']);
	expect(trackGradient(stops, 0.25)).toEqual([
		...head,
		0,
		'#111111',
		0.25,
		'#111111',
		0.2501,
		'transparent'
	]);
	expect(trackGradient(stops, 1)).toEqual([...head, 0, '#111111', 0.5, '#222222', 1, '#333333']);
});

test.each([
	['one value throughout', line.map(() => 3), [3, 3]],
	['only standing', line.map(() => 0.2), null],
	['no samples', [], null]
])('ramp edge: %s', (_, values, range) => {
	// spec: activity-log / Track coloring / A stop does not flatten the colors
	const r = trackRamp(line.slice(0, values.length), values, 0.5);
	expect(r && [r.low, r.high]).toEqual(range);
	expect(r?.stops.every(([, t]) => t === 0.5) ?? true).toBe(true);
});
