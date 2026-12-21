import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

type Plot = {
	opts: {
		series: { label: string; scale?: string; fill?: string }[];
		axes: { show?: boolean; side?: number; scale?: string; stroke?: string }[];
		scales: Record<string, { dir?: number }>;
		hooks: { setCursor: ((u: unknown) => void)[] };
	};
	data: (number | null)[][];
};
const plots = vi.hoisted(() => [] as Plot[]);
vi.mock('uplot', () => ({
	default: class {
		static sync = () => ({ key: 'activity' });
		static paths = { spline: () => () => null };
		constructor(opts: Plot['opts'], data: Plot['data']) {
			plots.push({ opts, data });
		}
		setSize() {}
		destroy() {}
	}
}));

import ActivityChart from './ActivityChart.svelte';
import MetricChart from './MetricChart.svelte';
import type { Streams } from './api';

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

const render = (streams: Streams = ride, family = 'ride', oncursor = vi.fn()) => {
	mounted.push(
		mount(ActivityChart, { target: document.body, props: { streams, family, oncursor } })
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

test('small chart shows its title, the average and the value under the cursor', () => {
	// spec: activity-analysis / Per-metric charts / Run with running dynamics (average)
	const series = { key: 'step_length', label: 'Step length', unit: 'm', values: [1.2, 1.3] };
	const oncursor = vi.fn();
	const props = { x: [0, 1], series, average: 1.25, index: 1, oncursor };
	mounted.push(mount(MetricChart, { target: document.body, props }));
	flushSync();
	const text = document.querySelector('figcaption')!.textContent.replaceAll('\u00a0', ' ');
	expect(text).toContain('Step length');
	expect(text).toContain('1.25 m');
	expect(text).toContain('1.30 m');
	expect(plots.at(-1)!.data).toEqual([
		[0, 1],
		[1.2, 1.3]
	]);
	plots.at(-1)!.opts.hooks.setCursor[0]({ cursor: { idx: 0 } });
	expect(oncursor).toHaveBeenCalledWith(0);
});
