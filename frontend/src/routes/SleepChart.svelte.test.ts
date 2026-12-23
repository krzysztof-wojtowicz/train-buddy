import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

const bars = vi.fn<(o: unknown) => () => null>(() => () => null);
vi.mock('uplot', () => {
	const U = vi.fn(function () {
		return { setSize: vi.fn(), destroy: vi.fn(), setData: vi.fn(), scales: { x: {} } };
	}) as unknown as { paths: object };
	U.paths = { spline: () => () => null, bars: (o: unknown) => bars(o) };
	return { default: U };
});

import SleepChart from '#lib/SleepChart.svelte';

let m: object;
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
	document.documentElement.removeAttribute('style');
	bars.mockClear();
});

type Opts = {
	series: {
		label?: string;
		stroke?: string;
		fill?: string;
		value: (u: null, v: number) => string;
	}[];
};
const render = async () => {
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
	const root = document.documentElement.style;
	root.setProperty('--metric-sleep', '#c9a0f0');
	root.setProperty('--muted', '#999999');
	root.setProperty('--success', '#00ff00');
	root.setProperty('--warning', '#ffff00');
	root.setProperty('--danger', '#ff0000');
	m = mount(SleepChart, {
		target: document.body,
		props: {
			dates: ['2026-12-18', '2026-12-19', '2026-12-20'],
			hours: [7.1666, null, 6],
			scores: [82, 72, 55],
			average: [7.1666, 7.1666, 6.58]
		}
	});
	flushSync();
	const U = (await import('uplot')).default as unknown as ReturnType<typeof vi.fn>;
	return U.mock.calls.at(-1)![0] as Opts;
};

test('two bars per day, duration purple and score beside it', async () => {
	// spec: health / Sleep chart card / Two bars per day
	const o = await render();
	expect(o.series[1].fill).toBe('#c9a0f0');
	expect(bars.mock.calls.map((c) => (c[0] as { align: number }).align)).toEqual([-1, 1]);
});

test('score bars are colored by the sleep score rule', async () => {
	// spec: health / Sleep chart card / Score bar colors
	await render();
	const disp = (
		bars.mock.calls[1][0] as {
			disp: { fill: { values: (u: unknown, i: number, a: number, b: number) => string[] } };
		}
	).disp;
	const u = { data: [[], [], [85, 72, 55]] };
	expect(disp.fill.values(u, 2, 0, 2)).toEqual(['#00ff00', '#ffff00', '#ff0000']);
});

test('a gray line shows the 7-day average sleep', async () => {
	// spec: health / Sleep chart card / Average sleep line
	const o = await render();
	expect(o.series[3].stroke).toBe('#999999');
	expect(o.series[3].label).toBe('7-day average');
});

test('hovering a night shows date, duration and score', async () => {
	// spec: health / Sleep chart card / Hover a night
	const o = await render();
	expect(o.series[0].value(null, Date.parse('2026-12-20T12:00:00Z') / 1000)).toBe(
		'Sun 20 Dec 2026'
	);
	expect(o.series[1].value(null, 7.1666)).toBe('7 h 9 min');
	expect(o.series[2].value(null, 81.6)).toBe('82');
});
