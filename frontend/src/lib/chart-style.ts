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

// Vertical line only (y off) plus a dot per series filled with the series color.
export const cursor = (extra: uPlot.Cursor = {}): uPlot.Cursor => ({
	y: false,
	drag: { x: false, y: false },
	points: {
		size: 7,
		width: 2,
		stroke: token('--surface'),
		fill: (u, i) => u.series[i].stroke as string
	},
	...extra
});
