import uPlot from 'uplot';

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
	width: 1.8,
	paths: uPlot.paths.spline!(),
	points: { show: false },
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

const DAY = 86400;
const fmt = (o: Intl.DateTimeFormatOptions, tz?: string) =>
	new Intl.DateTimeFormat('en-GB', { ...o, timeZone: tz });

// Day-or-longer ticks only, so a time of day never appears (design D3). Labels use local time because uPlot splits are local; dateSeries uses UTC because data sits at noon UTC. Do not unify.
export const dateAxis = (extra: uPlot.Axis = {}): uPlot.Axis => {
	const day = fmt({ day: 'numeric', month: 'short' });
	const month = fmt({ month: 'short' });
	const monthYear = fmt({ month: 'short', year: 'numeric' });
	const year = fmt({ year: 'numeric' });
	return axis({
		incrs: [1, 2, 7, 14, 30, 91, 182, 365].map((d) => d * DAY),
		values: (_u, splits, _i, _space, incr) =>
			splits.map((t) => {
				const d = new Date(t * 1000);
				if (incr >= 365 * DAY) return year.format(d);
				if (incr >= 28 * DAY) return (d.getMonth() === 0 ? monthYear : month).format(d);
				return day.format(d);
			}),
		...extra
	});
};

// x series whose hover shows the day, e.g. "Mon 14 Dec 2026". Data sits at noon UTC, so format in UTC.
export const dateSeries = (): uPlot.Series => {
	const f = fmt({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }, 'UTC');
	return {
		label: 'Date',
		value: (_u, v) => (v == null ? '–' : f.format(new Date(v * 1000)).replace(',', ''))
	};
};

// Short fade and slide after a chart is built; skipped under reduced motion (design D3).
export const reveal = (el: HTMLElement) => {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	el.animate(
		[
			{ opacity: 0, transform: 'translateY(4px)' },
			{ opacity: 1, transform: 'none' }
		],
		{ duration: 180, easing: 'ease-out' }
	);
};
