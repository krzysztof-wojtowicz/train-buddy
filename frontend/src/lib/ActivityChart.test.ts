import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

type Plot = {
	opts: {
		series: {
			label: string;
			scale?: string;
			fill?: string;
			stroke?: string;
			paths?: () => null;
			points?: { show: boolean };
		}[];
		axes: { show?: boolean; side?: number; scale?: string; stroke?: string }[];
		scales: Record<string, { dir?: number }>;
		hooks: { setCursor: ((u: unknown) => void)[]; draw: ((u: unknown) => void)[] };
	};
	data: (number | null)[][];
};
const plots = vi.hoisted(() => [] as Plot[]);
const redraw = vi.hoisted(() => vi.fn());
vi.mock('uplot', () => ({
	default: class {
		static sync = () => ({ key: 'activity' });
		static paths = { spline: () => () => null };
		constructor(opts: Plot['opts'], data: Plot['data']) {
			plots.push({ opts, data });
		}
		setSize() {}
		redraw = redraw;
		destroy() {}
	}
}));

import ActivityChart from './ActivityChart.svelte';
import MarksHost from './MarksHost.test.svelte';
import MetricChart from './MetricChart.svelte';
import type { Streams } from './api';
import type { Series } from './streams';

const ride: Streams = {
	sample_count: 3,
	channels: {
		time: [0, 1, 2],
		distance: [0, 1000, 2500],
		heartrate: [140, 150, 160],
		velocity: [5, 5, 5],
		watts: [200, 210, 220],
		altitude: [100, 101, 102]
	}
};

let mounted: object[] = [];
beforeEach(() => {
	plots.length = 0;
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
});
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
	document.documentElement.removeAttribute('style');
});

const render = (
	streams: Streams = ride,
	family = 'ride',
	oncursor = vi.fn(),
	marks: number[] = [],
	hover: [number, number | null] | null = null
) => {
	mounted.push(
		mount(ActivityChart, {
			target: document.body,
			props: { streams, family, oncursor, marks, hover }
		})
	);
	flushSync();
};
const chip = (name: string) =>
	[...document.querySelectorAll<HTMLButtonElement>('.bar button[aria-pressed]')].find((b) =>
		b.textContent?.includes(name)
	)!;
const labels = () =>
	plots
		.at(-1)!
		.opts.series.slice(1)
		.map((s) => s.label);
const click = (el: HTMLElement) => {
	el.click();
	flushSync();
};

test('ride offers heart rate, speed, power and elevation', () => {
	// spec: activity-analysis / Combined stream chart / Ride with all channels
	render();
	const names = [...document.querySelectorAll('.bar button[aria-pressed]')].map(
		(b) => b.textContent?.trim().split(/\s+/)[0]
	);
	expect(names).toEqual(['Heart', 'Speed', 'Power', 'Elevation', 'Time', 'Distance']);
});

test('run shows pace with faster at the top', () => {
	// spec: activity-analysis / Combined stream chart / Pace for a run
	render(ride, 'run');
	expect(chip('Pace')).toBeTruthy();
	expect(document.body.textContent).not.toContain('Speed');
	expect(plots.at(-1)!.opts.scales.velocity.dir).toBe(-1);
});

test('no power toggle without a power channel', () => {
	// spec: activity-analysis / Combined stream chart / Metric without channel not offered
	render({ sample_count: 1, channels: { heartrate: [1], velocity: [3] } }, 'run');
	expect(chip('Power')).toBeUndefined();
});

test('heart rate and speed are drawn by default', () => {
	// spec: activity-analysis / Metric toggles / Default metrics
	render();
	expect(labels()).toEqual(['Heart rate (bpm)', 'Speed (km/h)']);
});

test('turning elevation on draws it as a filled area behind the lines', () => {
	// spec: activity-analysis / Metric toggles / Turn a metric on
	render();
	click(chip('Elevation'));
	expect(labels()).toEqual(['Elevation (m)', 'Heart rate (bpm)', 'Speed (km/h)']);
	expect(plots.at(-1)!.opts.series[1]).toHaveProperty('fill');
});

test('turning heart rate off keeps the others', () => {
	// spec: activity-analysis / Metric toggles / Turn a metric off
	render();
	click(chip('Heart'));
	expect(labels()).toEqual(['Speed (km/h)']);
});

test('two metrics get a left and a right axis', () => {
	// spec: activity-analysis / Readable value axes / Two metrics shown
	document.documentElement.style.setProperty('--metric-hr', '#ff0000');
	document.documentElement.style.setProperty('--metric-speed', '#0000ff');
	render();
	const axes = plots.at(-1)!.opts.axes.slice(1);
	expect(axes.map((a) => [a.scale, a.show, a.side, a.stroke])).toEqual([
		['heartrate', true, 3, '#ff0000'],
		['velocity', true, 1, '#0000ff']
	]);
});

test('four metrics label two axes and show every value under the cursor', () => {
	// spec: activity-analysis / Readable value axes / Four metrics shown
	render();
	click(chip('Power'));
	click(chip('Elevation'));
	const p = plots.at(-1)!;
	expect(
		p.opts.axes
			.slice(1)
			.filter((a) => a.show)
			.map((a) => a.scale)
			.sort()
	).toEqual(['heartrate', 'velocity']);
	p.opts.hooks.setCursor[0]({ cursor: { idx: 1 } });
	flushSync();
	const text = document.querySelector('.bar')!.textContent;
	for (const v of ['150', '18', '210', '101']) expect(text).toContain(v);
});

test('cursor index reaches the parent', () => {
	// spec: activity-analysis / Charts synchronized with the map (wiring)
	const oncursor = vi.fn();
	render(ride, 'ride', oncursor);
	plots.at(-1)!.opts.hooks.setCursor[0]({ cursor: { idx: 2 } });
	expect(oncursor).toHaveBeenCalledWith(2);
});

test('distance axis plots against km', () => {
	// spec: activity-analysis / Time or distance axis / Switch to distance
	render();
	click(chip('Distance'));
	expect(plots.at(-1)!.data[0]).toEqual([0, 1, 2.5]);
});

test('paused periods are cut out of the time axis', () => {
	// spec: activity-analysis / Time or distance axis / Paused periods cut out
	const time = [0, 1, 902, 903];
	render({ sample_count: 4, channels: { time, heartrate: time } });
	expect(plots.at(-1)!.data[0]).toEqual([0, 1, 2, 3]);
});

test('no axis toggle without a distance channel', () => {
	// spec: activity-analysis / Time or distance axis / No distance channel
	render({ sample_count: 2, channels: { time: [0, 1], heartrate: [100, 101] } });
	expect(document.querySelector('[role=group]')).toBeNull();
	expect(plots.at(-1)!.data[0]).toEqual([0, 1]);
});

const dots = { color: '--metric-cadence', draw: 'dots' } as const;
const mountMetric = (series: Series, index: number | null = null, oncursor = vi.fn()) => {
	const props = { x: [0, 1], series, average: 1.25, index, oncursor };
	mounted.push(mount(MetricChart, { target: document.body, props }));
	flushSync();
	return document.querySelector('figcaption')!.textContent.replaceAll('\u00a0', ' ');
};

test('small chart shows its title and the average, or the value under the cursor', () => {
	// spec: activity-analysis / Per-metric charts / Run with running dynamics (average)
	const series = { key: 'cadence', label: 'Cadence', unit: 'spm', values: [170, 172], ...dots };
	const oncursor = vi.fn();
	const text = mountMetric(series, 1, oncursor);
	expect(text).toContain('Cadence');
	expect(text).toContain('172 spm');
	expect(text).not.toContain('1.25');
	expect(plots.at(-1)!.data).toEqual([
		[0, 1],
		[170, 172]
	]);
	plots.at(-1)!.opts.hooks.setCursor[0]({ cursor: { idx: 0 } });
	expect(oncursor).toHaveBeenCalledWith(0);
});

test('without a cursor the heading shows the average', () => {
	// spec: activity-analysis / Per-metric charts / Run with running dynamics (average)
	const series = {
		key: 'step_length',
		label: 'Stride length',
		unit: 'm',
		values: [1.2, 1.3],
		...dots
	};
	expect(mountMetric(series)).toContain('1.25 m');
});

test('GAP is a line and cadence is dots in orange', () => {
	// spec: activity-analysis / Per-metric chart style / Dots and lines
	document.documentElement.style.setProperty('--metric-speed', '#0000ff');
	document.documentElement.style.setProperty('--metric-cadence', '#ff8800');
	mountMetric({
		key: 'gap',
		label: 'GAP',
		unit: 'min/km',
		values: [300, 310],
		color: '--metric-speed',
		draw: 'line'
	});
	let s = plots.at(-1)!.opts.series[1];
	expect([s.stroke, s.points?.show]).toEqual(['#0000ff', false]);
	mountMetric({ key: 'cadence', label: 'Cadence', unit: 'spm', values: [170, 172], ...dots });
	s = plots.at(-1)!.opts.series[1];
	expect([s.stroke, s.points?.show, s.paths?.()]).toEqual(['#ff8800', true, null]);
});

test('ground contact time dots are split and colored by band', () => {
	// spec: activity-analysis / Running dynamics quality bands / Ground contact time bands
	for (const b of ['excellent', 'good', 'average', 'fair', 'poor'])
		document.documentElement.style.setProperty(`--band-${b}`, `#00000${b.length}`);
	const values = [210, 230, 260, 300, 320];
	mountMetric({
		key: 'stance_time',
		label: 'Ground contact time',
		unit: 'ms',
		values,
		color: '--accent',
		draw: 'dots'
	});
	const p = plots.at(-1)!;
	expect(p.data.slice(1)).toEqual([
		[210, null, null, null, null],
		[null, 230, null, null, null],
		[null, null, 260, null, null],
		[null, null, null, 300, null],
		[null, null, null, null, 320]
	]);
	expect(p.opts.series.slice(1).map((s) => s.stroke)).toEqual([
		'#000009',
		'#000004',
		'#000007',
		'#000004',
		'#000004'
	]);
});

test('null samples in a banded series draw nothing and keep every band series aligned', () => {
	// spec: activity-analysis / Running dynamics quality bands (edge: missing samples)
	mountMetric({
		key: 'stance_time',
		label: 'Ground contact time',
		unit: 'ms',
		values: [null, 230, null],
		color: '--accent',
		draw: 'dots'
	});
	const d = plots.at(-1)!.data.slice(1);
	expect(d.every((col) => col.length === 3)).toBe(true);
	expect(d.flat().filter((v) => v !== null)).toEqual([230]);
});

test('a hairline separates the chart section from the summary', () => {
	// spec: activity-analysis / Combined stream chart (section separated)
	render();
	expect(document.querySelector('hr')).not.toBeNull();
});

test('speed shows one decimal under the cursor', () => {
	// spec: activity-analysis / Metric toggles / Speed with one decimal
	render({ ...ride, channels: { ...ride.channels, velocity: [7.5962, 5, 5] } });
	plots.at(-1)!.opts.hooks.setCursor[0]({ cursor: { idx: 0 } });
	flushSync();
	expect(chip('Speed').textContent).toContain('27.3');
});

test('chips and the axis switch share one row, switch on the right', () => {
	// spec: activity-analysis / Time or distance axis / Switch to distance (layout)
	render();
	const bar = document.querySelector('.bar')!;
	expect(bar.children[0].classList.contains('chips')).toBe(true);
	expect(bar.children[1].getAttribute('role')).toBe('group');
});

// Runs the draw hook against a fake canvas; returns the x pixel of each line (valToPos = value * 10).
const lines = () => {
	const xs: number[] = [];
	const ctx = {
		save() {},
		restore() {},
		beginPath() {},
		stroke() {},
		moveTo: (px: number) => xs.push(px),
		lineTo() {},
		strokeStyle: '',
		lineWidth: 0
	};
	const u = { ctx, bbox: { top: 0, height: 100 }, valToPos: (v: number) => v * 10 };
	plots.at(-1)!.opts.hooks.draw[0](u);
	return xs;
};
const long: Streams = {
	sample_count: 5,
	channels: {
		time: [0, 100, 200, 300, 400],
		distance: [0, 1000, 2000, 3000, 4000],
		heartrate: [1, 1, 1, 1, 1]
	}
};

test('lines at lap starts on the time axis', () => {
	// spec: activity-analysis / Lap boundaries on the combined chart / Lines at laps
	render(long, 'ride', vi.fn(), [100, 300]);
	expect(lines()).toEqual([10.5, 30.5]);
});

test('lines stay at the same laps on the distance axis', () => {
	// spec: activity-analysis / Lap boundaries on the combined chart / Lines at laps
	render(long, 'ride', vi.fn(), [100, 300]);
	click(chip('Distance'));
	expect(lines()).toEqual([10.5, 30.5]); // 1 km and 3 km, value * 10
});

test('no marks draw no lines', () => {
	// spec: activity-analysis / Lap boundaries on the combined chart / One segment, no line
	render(long);
	expect(lines()).toEqual([]);
});

test('changing the marks redraws the lines', () => {
	// spec: activity-analysis / Lap boundaries on the combined chart / Lines follow the toggle
	const host: { set: (m: number[]) => void } = mount(MarksHost, {
		target: document.body,
		props: { streams: long }
	});
	mounted.push(host);
	flushSync();
	const before = plots.length;
	expect(lines()).toEqual([10.5]);
	host.set([100, 300]);
	flushSync();
	expect(plots.length).toBeGreaterThan(before);
	expect(lines()).toEqual([10.5, 30.5]);
});

// Runs the draw hook; returns the [left, width] of each shaded rect (valToPos = value * 10).
const shades = () => {
	const rects: number[][] = [];
	const ctx = {
		save() {},
		restore() {},
		beginPath() {},
		stroke() {},
		moveTo() {},
		lineTo() {},
		fillRect: (l: number, _t: number, w: number) => rects.push([l, w])
	};
	const u = { ctx, bbox: { top: 0, height: 100 }, valToPos: (v: number) => v * 10 };
	plots.at(-1)!.opts.hooks.draw[0](u);
	return rects;
};

test('hovered lap shaded from its start to the next lap start', () => {
	// spec: activity-analysis / Lap boundaries on the combined chart / Hovered lap shaded on the chart
	render(long, 'ride', vi.fn(), [], [100, 300]);
	expect(shades()).toEqual([[10, 20]]);
});

test('hovered lap shaded on the distance axis, last lap to the end', () => {
	// spec: activity-analysis / Lap boundaries on the combined chart / Hovered lap shaded on the chart
	render(long, 'ride', vi.fn(), [], [300, null]);
	click(chip('Distance'));
	expect(shades()).toEqual([[30, 10]]);
});

test('no hover, no shade', () => {
	// spec: activity-analysis / Lap boundaries on the combined chart / Hovered lap shaded on the chart
	render(long);
	expect(shades()).toEqual([]);
});

test('hover span ending past the last sample shades to the end', () => {
	// spec: activity-analysis / Lap boundaries on the combined chart / Hovered lap shaded on the chart
	render(long, 'ride', vi.fn(), [], [300, 9999]);
	expect(shades()).toEqual([[30, 10]]);
});

test('changing hover redraws the same plot without rebuilding', () => {
	// spec: activity-analysis / Lap boundaries on the combined chart / Hovered lap shaded on the chart
	const host: { setHover: (h: [number, number | null] | null) => void } = mount(MarksHost, {
		target: document.body,
		props: { streams: long }
	});
	mounted.push(host);
	flushSync();
	const before = plots.length;
	redraw.mockClear();
	host.setHover([100, 300]);
	flushSync();
	expect(plots.length).toBe(before);
	expect(redraw).toHaveBeenCalledTimes(1);
});
