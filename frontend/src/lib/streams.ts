import type { Streams } from './api';
import { formatClock } from './locale';

export type Series = {
	key: string;
	label: string;
	unit: string;
	values: (number | null)[];
	color: string; // CSS custom property; banded metrics are recolored per sample by `band`
	draw: 'line' | 'dots';
};
export type Coord = [lng: number, lat: number];

const PAUSE_GAP = 10; // s; a longer step between samples is a pause (design D8)
const MIN_PACE_SPEED = 1.2; // m/s (~14 min/km); slower samples (walking, standing) would squash the pace axis

// Recorded seconds with pauses cut out: a pause advances the axis by 1 s only.
export function movingTime(time: (number | null)[]): number[] {
	const out: number[] = [];
	let prev: number | null = null;
	for (const t of time) {
		const last = out.at(-1);
		if (last === undefined) out.push(0);
		else if (t === null || prev === null) out.push(last + 1);
		else out.push(last + (t - prev > PAUSE_GAP ? 1 : t - prev));
		if (t !== null) prev = t;
	}
	return out;
}

// Energy cost of running per metre (J/kg/m) at grade i as a fraction (Minetti 2002); 3.6 on flat ground.
const minetti = (i: number) =>
	155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i ** 2 + 19.5 * i + 3.6;
const MAX_GRADE = 0.45; // the polynomial is only fitted up to here

const dropped = (v: number) => v < MIN_PACE_SPEED;
const pace = (v: number) => (dropped(v) ? null : 1000 / v);

// Grade-adjusted pace in s/km: the pace on flat ground that costs the same energy (design D4).
function gapPace(velocity: (number | null)[], grade: (number | null)[]): (number | null)[] {
	return velocity.map((v, k) => {
		const g = grade[k];
		if (v == null || g == null || dropped(v)) return null; // same standstill cutoff as plain pace
		const i = Math.max(-MAX_GRADE, Math.min(MAX_GRADE, g / 100));
		return (1000 * minetti(0)) / (v * minetti(i));
	});
}

// Banded metrics are recolored per sample by `band`; their color here is only a fallback.
const STYLE: Record<string, [color: string, draw: Series['draw']]> = {
	cadence: ['--metric-cadence', 'dots'],
	step_length: ['--metric-stride', 'dots'],
	stance_time: ['--accent', 'dots'],
	stance_balance: ['--accent', 'dots'],
	vertical_oscillation: ['--accent', 'dots'],
	vertical_ratio: ['--accent', 'dots']
};

export type Band = 'excellent' | 'good' | 'average' | 'fair' | 'poor';
export const BANDS: Band[] = ['excellent', 'good', 'average', 'fair', 'poor'];
// Upper limits of excellent, good and average (exclusive) and of fair (inclusive), Garmin Connect's running dynamics (design D15).
const LIMITS: Record<string, [number, number, number, number]> = {
	stance_time: [218, 249, 278, 308],
	vertical_oscillation: [6.4, 8.2, 9.8, 11.5],
	vertical_ratio: [6.1, 7.5, 8.7, 10.1]
};
export const isBanded = (key: string) => key === 'stance_balance' || key in LIMITS;

// The quality band of one displayed sample, or null for a missing sample or an unbanded metric.
export function band(key: string, v: number | null): Band | null {
	if (v === null) return null;
	if (key === 'stance_balance') {
		if (v >= 49.3 && v <= 50.7) return 'average';
		return v >= 47.9 && v <= 52.2 ? 'fair' : 'poor';
	}
	const l = LIMITS[key];
	if (!l) return null;
	return v < l[0]
		? 'excellent'
		: v < l[1]
			? 'good'
			: v < l[2]
				? 'average'
				: v <= l[3]
					? 'fair'
					: 'poor';
}

// Series with data only, values converted for display (design D14, D15).
function pick(
	s: Streams,
	specs: readonly (readonly [
		key: string,
		label: string,
		unit: string,
		f?: (v: number) => number | null
	])[]
) {
	const out: Series[] = [];
	for (const [key, label, unit, f = (v: number) => v] of specs) {
		const values = s.channels[key]?.map((v) => (v === null ? null : f(v)));
		const [color, draw] = STYLE[key] ?? ['--accent', 'line'];
		if (values?.some((v) => v !== null)) out.push({ key, label, unit, values, color, draw });
	}
	return out;
}

// The metrics of the combined chart in fixed order: heart rate, speed or pace, power, elevation.
export function mainSeries(s: Streams, family: string): Series[] {
	const run = family === 'run';
	return pick(s, [
		['heartrate', 'Heart rate', 'bpm'],
		run ? ['velocity', 'Pace', 'min/km', pace] : ['velocity', 'Speed', 'km/h', (v) => v * 3.6],
		['watts', 'Power', 'W'],
		['altitude', 'Elevation', 'm']
	]);
}

// The small per-metric charts: cadence, GAP (run family) and running dynamics.
export function metricSeries(s: Streams, family: string): Series[] {
	const run = family === 'run';
	const out = pick(s, [
		['cadence', 'Cadence', run ? 'spm' : 'rpm', (v) => (run ? v * 2 : v)],
		...(run
			? ([
					['stance_time', 'Ground contact time', 'ms'],
					['stance_balance', 'Ground contact balance', '% L'],
					['vertical_oscillation', 'Vertical oscillation', 'cm', (v: number) => v / 10],
					['vertical_ratio', 'Vertical ratio', '%'],
					['step_length', 'Stride length', 'm', (v: number) => v / 1000]
				] as const)
			: [])
	]);
	const { velocity, grade } = s.channels;
	if (run && velocity && grade) {
		const values = gapPace(velocity, grade);
		if (values.some((v) => v !== null))
			out.splice(1, 0, {
				key: 'gap',
				label: 'GAP',
				unit: 'min/km',
				values,
				color: '--metric-speed',
				draw: 'line'
			});
	}
	return out;
}

// X values in moving seconds, or the sample index when there is no time channel.
export function timeAxis(s: Streams): number[] {
	return s.channels.time?.length
		? movingTime(s.channels.time)
		: Array.from({ length: s.sample_count }, (_, i) => i);
}

// X values in km, or null without a distance channel. Gaps repeat the last distance.
export function distanceAxis(s: Streams): number[] | null {
	const d = s.channels.distance;
	if (!d?.some((v) => v !== null)) return null;
	let last = 0;
	return d.map((v) => (last = (v ?? last * 1000) / 1000));
}

export function positionAt(s: Streams, i: number): Coord | null {
	const lat = s.channels.lat?.[i];
	const lng = s.channels.lng?.[i];
	return lat == null || lng == null ? null : [lng, lat];
}

// `index` holds the sample behind each point, so other channels line up with the track.
export function trackCoords(
	s: Streams
): { coords: Coord[]; index: number[]; bounds: [Coord, Coord] } | null {
	const coords: Coord[] = [];
	const index: number[] = [];
	for (let i = 0; i < s.sample_count; i++) {
		const p = positionAt(s, i);
		if (p) {
			coords.push(p);
			index.push(i);
		}
	}
	if (!coords.length) return null;
	const lngs = coords.map((c) => c[0]);
	const lats = coords.map((c) => c[1]);
	return {
		coords,
		index,
		bounds: [
			[Math.min(...lngs), Math.min(...lats)],
			[Math.max(...lngs), Math.max(...lats)]
		]
	};
}

export const STANDSTILL = 0.5; // m/s; slower is standing, not slow moving
const MAX_STOPS = 64;

// Colors along the track: [fraction of its length, position on the ramp 0..1], between the 5th and
// 95th percentile of the values. Values below `floor` (standing) do not stretch that range.
export function trackRamp(
	coords: Coord[],
	values: (number | null)[],
	floor = -Infinity
): { stops: [number, number][]; low: number; high: number } | null {
	const usual = values.filter((v): v is number => v !== null && v >= floor).sort((a, b) => a - b);
	if (!usual.length) return null;
	const at = (p: number) => usual[Math.round(p * (usual.length - 1))];
	const low = at(0.05);
	const high = at(0.95);
	const dist = [0];
	for (let i = 1; i < coords.length; i++) {
		const dx = (coords[i][0] - coords[i - 1][0]) * Math.cos((coords[i][1] * Math.PI) / 180);
		dist.push(dist[i - 1] + Math.hypot(dx, coords[i][1] - coords[i - 1][1]));
	}
	const total = dist.at(-1) || 1;
	// mean value per stretch of the line; a gap or an empty stretch takes its neighbour's
	const sum = Array<number>(MAX_STOPS).fill(0);
	const n = Array<number>(MAX_STOPS).fill(0);
	values.forEach((v, i) => {
		// standing samples pile up in one stretch and would outweigh the moving ones
		if (v === null || v < floor) return;
		const k = Math.round((dist[i] / total) * (MAX_STOPS - 1));
		sum[k] += v;
		n[k]++;
	});
	let last = n.findIndex((c) => c > 0);
	const stops = sum.map((_, k): [number, number] => {
		if (n[k]) last = k;
		const v = sum[last] / n[last];
		const t = high > low ? Math.max(0, Math.min(1, (v - low) / (high - low))) : 0.5;
		return [k / (MAX_STOPS - 1), t];
	});
	return { stops, low, high };
}

// A `#rrggbb` color at t (0..1) on the low, middle, high ramp.
export function rampColor(t: number, colors: readonly [string, string, string]): string {
	const k = t < 0.5 ? 0 : 1;
	const f = t * 2 - k;
	const channel = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16);
	return `#${[1, 3, 5]
		.map((i) =>
			Math.round(channel(colors[k], i) * (1 - f) + channel(colors[k + 1], i) * f)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`;
}

// The MapLibre `line-gradient` expression: the stops drawn up to `progress`, transparent after it.
export function trackGradient(stops: [number, string][], progress: number) {
	let drawn = stops;
	if (progress <= 0 || !stops.length) drawn = [[0, 'transparent']];
	else if (progress < 1) {
		drawn = stops.filter(([p]) => p < progress);
		const color = drawn.at(-1)![1];
		drawn.push([progress, color], [progress + 1e-4, 'transparent']);
	}
	return ['interpolate', ['linear'], ['line-progress'], ...drawn.flat()];
}

// Centered moving average over `window` points; the first and last point stay as they are (design D13).
export function smoothTrack(coords: Coord[], window: number): Coord[] {
	const h = Math.floor(window / 2);
	return coords.map((c, i) => {
		if (i === 0 || i === coords.length - 1) return c;
		const k = Math.min(h, i, coords.length - 1 - i);
		const part = coords.slice(i - k, i + k + 1);
		return [
			part.reduce((a, p) => a + p[0], 0) / part.length,
			part.reduce((a, p) => a + p[1], 0) / part.length
		];
	});
}

const DECIMALS: Record<string, number> = {
	velocity: 1,
	vertical_oscillation: 1,
	vertical_ratio: 1,
	stance_balance: 1,
	step_length: 2
};

// A sample for display: pace as m:ss, other units rounded to what the sensor resolves.
export function formatValue(s: Series, v: number | null): string {
	if (v == null) return '–';
	if (s.unit === 'min/km') return formatClock(v);
	return v.toFixed(DECIMALS[s.key] ?? 0);
}

// The headline of a per-metric chart: the mean of the samples, except GAP, which uses the source's own average (design D4).
export function averageOf(s: Series, gapSpeed: number | null): number | null {
	if (s.key === 'gap' && gapSpeed) return 1000 / gapSpeed;
	const v = s.values.filter((x): x is number => x !== null);
	return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
