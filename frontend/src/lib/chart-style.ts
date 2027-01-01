import uPlot from 'uplot';
import { finger } from './finger';

const token = (name: string) =>
	getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Shared uPlot look (design D6): no grid, no ticks, mono labels.
export const axis = (extra: uPlot.Axis = {}): uPlot.Axis => ({
	stroke: token('--muted'),
	grid: { show: false },
	ticks: { show: false },
	font: `11px ${token('--font-mono')}`,
	...extra
});

// Smoothed line without point markers; wellness re-enables points for isolated values.
export const line = (color: string, extra: uPlot.Series = {}): uPlot.Series => ({
	stroke: color,
	width: 2.25,
	paths: uPlot.paths.spline!(),
	points: { show: false },
	...extra
});

// Points only, no line: for noisy per-sample metrics (design D15).
export const dots = (color: string, extra: uPlot.Series = {}): uPlot.Series => ({
	stroke: color,
	paths: () => null,
	points: { show: true, size: 3, stroke: color, fill: color },
	...extra
});

// Vertical line only (y off) plus a filled dot per line series; bar series (with a fill) get none.
export const cursor = (extra: uPlot.Cursor = {}): uPlot.Cursor => ({
	y: false,
	drag: { x: false, y: false },
	points: {
		size: 10,
		width: 0,
		fill: (u, i) => {
			// uPlot normalizes series stroke and fill to functions, so resolve both.
			const s = u.series[i];
			const f = typeof s.fill === 'function' ? s.fill(u, i) : s.fill;
			if (f) return 'transparent';
			return (typeof s.stroke === 'function' ? s.stroke(u, i) : s.stroke) as string;
		}
	},
	...extra
});

// The cursor follows a finger (design D7); a mouse stays uPlot's own.
export const touch = (): uPlot.Plugin => {
	let destroy = () => {};
	return {
		hooks: {
			init: (u) => {
				// the untyped third argument publishes to synced charts
				const synced = u as unknown as {
					setCursor: (at: object, fire: boolean, publish: boolean) => void;
				};
				const move = (left: number, top: number) => synced.setCursor({ left, top }, true, true);
				const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
				u.over.style.touchAction = 'pan-y';
				({ destroy } = finger(u.over, {
					root: u.root,
					pick: (e) => {
						const r = u.over.getBoundingClientRect();
						move(clamp(e.clientX - r.left, r.width), clamp(e.clientY - r.top, r.height));
					},
					clear: () => move(-10, -10)
				}));
			},
			// tokens.css shows legend values only for a marked chart
			setCursor: (u) => {
				u.root.classList.toggle('u-picked', u.cursor.idx != null);
			},
			destroy: () => destroy()
		}
	};
};

const DAY = 86400;
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', o);

// Day-or-longer ticks only, so a time of day never appears (design D3). uPlot splits are local, so labels are too.
export const dateAxis = (extra: uPlot.Axis = {}): uPlot.Axis => {
	const day = fmt({ day: 'numeric', month: 'short' });
	const month = fmt({ month: 'short' });
	const monthYear = fmt({ month: 'short', year: 'numeric' });
	const year = fmt({ year: 'numeric' });
	return axis({
		incrs: [1, 2, 7, 14, 30, 91, 182, 365, 730].map((d) => d * DAY),
		values: (_u, splits, _i, _space, incr) =>
			splits.map((t, i) => {
				const d = new Date(t * 1000);
				if (incr >= 365 * DAY) return year.format(d);
				// steps of half a year may never land on January, so any first label of a new year names it
				const newYear =
					d.getMonth() === 0 ||
					(i > 0 && new Date(splits[i - 1] * 1000).getFullYear() < d.getFullYear());
				if (incr >= 28 * DAY) return (newYear ? monthYear : month).format(d);
				return day.format(d);
			}),
		...extra
	});
};

// x series whose hover shows the local day, e.g. "Mon 14 Dec 2026".
export const dateSeries = (): uPlot.Series => {
	const f = fmt({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
	return {
		label: 'Date',
		value: (_u, v) => (v == null ? '–' : f.format(new Date(v * 1000)).replace(',', ''))
	};
};

export const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const lerpWindow = (
	from: [number, number],
	to: [number, number],
	t: number
): [number, number] => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];

const frames = new WeakMap<uPlot, number>();

// Zoom the x scale from the current window to the new data's window (design D9). Both sets end on the same day, so the longer one holds the shorter.
export const zoomTo = (u: uPlot, next: uPlot.AlignedData) => {
	const cancel = () => cancelAnimationFrame(frames.get(u) ?? 0);
	cancel();
	const { min, max } = u.scales.x;
	const nx = next[0];
	if (
		min == null ||
		max == null ||
		!nx.length ||
		matchMedia('(prefers-reduced-motion: reduce)').matches
	) {
		u.setData(next);
		return cancel;
	}
	if (nx.length > u.data[0].length) u.setData(next, false);
	const from: [number, number] = [min, max];
	const to: [number, number] = [nx[0], nx[nx.length - 1]];
	// every other scale tweens to the range its own range function gives the new data, so nothing snaps at the end
	const ys = Object.keys(u.scales).flatMap((k) => {
		const sc = u.scales[k];
		if (k === 'x' || sc.min == null || sc.max == null || typeof sc.range !== 'function') return [];
		const finite = u.series.flatMap((s, i) =>
			i && s.show !== false && s.scale === k
				? Array.from(next[i]).filter((v): v is number => v != null)
				: []
		);
		if (!finite.length) return [];
		const [a, b] = sc.range(u, Math.min(...finite), Math.max(...finite), k);
		return a == null || b == null
			? []
			: [{ k, from: [sc.min, sc.max] as [number, number], to: [a, b] as [number, number] }];
	});
	let start: number | undefined;
	const step = (ts: number) => {
		start ??= ts;
		const t = Math.min(1, (ts - start) / 350);
		const [a, b] = lerpWindow(from, to, ease(t));
		u.setScale('x', { min: a, max: b });
		for (const y of ys) {
			const [lo, hi] = lerpWindow(y.from, y.to, ease(t));
			u.setScale(y.k, { min: lo, max: hi });
		}
		if (t < 1) frames.set(u, requestAnimationFrame(step));
		else u.setData(next);
	};
	frames.set(u, requestAnimationFrame(step));
	return cancel;
};
