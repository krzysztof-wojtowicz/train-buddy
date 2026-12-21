import type { Streams } from './api';

export type Series = { key: string; label: string; unit: string; values: (number | null)[] };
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

// Charts to draw, in display order, with values converted for display (design D6).
export function chartSeries(s: Streams, family: string): { x: number[]; series: Series[] } {
	const ch = s.channels;
	const xs = ch.time?.length
		? movingTime(ch.time)
		: Array.from({ length: s.sample_count }, (_, i) => i);
	const out: Series[] = [];
	const add = (key: string, label: string, unit: string, f = (v: number): number | null => v) => {
		const values = ch[key]?.map((v) => (v === null ? null : f(v)));
		if (values?.some((v) => v !== null)) out.push({ key, label, unit, values });
	};
	add('heartrate', 'Heart rate', 'bpm');
	add('watts', 'Power', 'W');
	if (family === 'run')
		add('velocity', 'Pace', 'min/km', (v) => (v < MIN_PACE_SPEED ? null : 1000 / v));
	else add('velocity', 'Speed', 'km/h', (v) => v * 3.6);
	add('altitude', 'Altitude', 'm');
	add('cadence', 'Cadence', family === 'run' ? 'spm' : 'rpm');
	return { x: xs, series: out };
}

export function positionAt(s: Streams, i: number): Coord | null {
	const lat = s.channels.lat?.[i];
	const lng = s.channels.lng?.[i];
	return lat == null || lng == null ? null : [lng, lat];
}

export function trackCoords(s: Streams): { coords: Coord[]; bounds: [Coord, Coord] } | null {
	const coords: Coord[] = [];
	for (let i = 0; i < s.sample_count; i++) {
		const p = positionAt(s, i);
		if (p) coords.push(p);
	}
	if (!coords.length) return null;
	const lngs = coords.map((c) => c[0]);
	const lats = coords.map((c) => c[1]);
	return {
		coords,
		bounds: [
			[Math.min(...lngs), Math.min(...lats)],
			[Math.max(...lngs), Math.max(...lats)]
		]
	};
}

const THUMB_POINTS = 200;

/** SVG path of the track fitted into w x h with its aspect ratio kept; '' without a drawable track (design D12). */
export function trackPath(
	lat: (number | null)[],
	lng: (number | null)[],
	w: number,
	h: number
): string {
	const pts: [number, number][] = [];
	lat.forEach((la, i) => {
		const lo = lng[i];
		if (la != null && lo != null) pts.push([lo, la]);
	});
	if (pts.length < 2) return '';
	const k = Math.cos((pts.reduce((a, p) => a + p[1], 0) / pts.length) * (Math.PI / 180));
	const step = Math.ceil(pts.length / THUMB_POINTS);
	const xy = pts
		.filter((_, i) => i % step === 0 || i === pts.length - 1)
		.map(([lo, la]) => [lo * k, -la]);
	const [x0, x1] = [Math.min(...xy.map((p) => p[0])), Math.max(...xy.map((p) => p[0]))];
	const [y0, y1] = [Math.min(...xy.map((p) => p[1])), Math.max(...xy.map((p) => p[1]))];
	if (x1 === x0 && y1 === y0) return '';
	const s = Math.min(x1 > x0 ? w / (x1 - x0) : Infinity, y1 > y0 ? h / (y1 - y0) : Infinity);
	const [ox, oy] = [(w - (x1 - x0) * s) / 2, (h - (y1 - y0) * s) / 2];
	return xy
		.map(
			([x, y], i) =>
				`${i ? 'L' : 'M'}${(ox + (x - x0) * s).toFixed(1)} ${(oy + (y - y0) * s).toFixed(1)}`
		)
		.join('');
}
