import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

vi.mock('uplot', () => {
	const U = vi.fn(function () {
		return { setSize: vi.fn(), destroy: vi.fn(), setData: vi.fn(), scales: { x: {} } };
	}) as unknown as { paths: object };
	U.paths = { spline: () => () => null, bars: () => () => null };
	return { default: U };
});

import WellnessChart from '#lib/WellnessChart.svelte';
import FitnessChart from '#lib/FitnessChart.svelte';

let m: object | undefined;
afterEach(() => {
	if (m) void unmount(m);
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
});

const day = { date: '2026-01-01', ctl: 1, atl: 1, tsb: 0, load: 1 };
const charts: [string, object, object][] = [
	['wellness', WellnessChart, { dates: ['2026-01-01'], values: [1], label: 'HRV' }],
	['fitness', FitnessChart, { days: [day] }]
];

test.each(charts)('keeps one plot (%s)', async (_n, comp, props) => {
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
	const p = $state(props as Record<string, unknown>);
	m = mount(comp as typeof WellnessChart, { target: document.body, props: p as never });
	flushSync();
	const U = (await import('uplot')).default as unknown as ReturnType<typeof vi.fn>;
	const before = U.mock.calls.length;
	const plot = U.mock.results.at(-1)!.value as { setData: () => void };
	if ('days' in p) p.days = [day, { ...day, date: '2026-01-02' }];
	else Object.assign(p, { dates: ['2026-01-01', '2026-01-02'], values: [1, 2] });
	flushSync();
	expect(U.mock.calls.length).toBe(before);
	const { setData } = plot;
	expect(setData).toHaveBeenCalledOnce();
});

test('wellness chart refits when its box gets narrower', async () => {
	// spec: dashboard / Dashboard refits on resize
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	let fire = () => {};
	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(cb: () => void) {
				fire = cb;
			}
			observe(el: HTMLElement) {
				Object.defineProperty(el, 'clientWidth', { value: 300, configurable: true });
			}
			disconnect() {}
		}
	);
	m = mount(WellnessChart, {
		target: document.body,
		props: { dates: ['2026-01-01'], values: [1], label: 'HRV' }
	});
	flushSync();
	const U = (await import('uplot')).default as unknown as ReturnType<typeof vi.fn>;
	const plot = U.mock.results.at(-1)!.value as { setSize: ReturnType<typeof vi.fn> };
	fire();
	expect(plot.setSize).toHaveBeenCalledWith(expect.objectContaining({ width: 300 }));
});

test('wellness chart draws the band and the average when given', async () => {
	// spec: health / Heart chart cards / HRV band
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
	m = mount(WellnessChart, {
		target: document.body,
		props: {
			dates: ['2026-01-01'],
			values: [1],
			label: 'HRV',
			height: 240,
			average: [1],
			band: { low: 46, high: 58 },
			format: (v: number) => `${v} steps`
		}
	});
	flushSync();
	const U = (await import('uplot')).default as unknown as ReturnType<typeof vi.fn>;
	const [opts, data] = U.mock.calls.at(-1)! as [
		{ height: number; series: unknown[]; hooks: { drawClear: unknown[] } },
		unknown[]
	];
	expect(opts.height).toBe(240);
	expect(opts.series).toHaveLength(3);
	// spec: health / Heart chart cards / Hover a day
	const hover = (i: number) =>
		(opts.series[i] as { value: (u: null, v: number) => string }).value(null, 9812);
	expect([hover(1), hover(2)]).toEqual(['9812 steps', '9812 steps']);
	expect(data).toHaveLength(3);
	expect(opts.hooks.drawClear).toHaveLength(1);
});

test.each([
	['line', 2.25],
	['bars', undefined]
])('wellness chart %s takes the metric color', async (kind, width) => {
	// spec: health / Steps and floors chart cards / Steps bars
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
	document.documentElement.style.setProperty('--chart-2', '#7fa8e0');
	m = mount(WellnessChart, {
		target: document.body,
		props: { dates: ['2026-01-01'], values: [1], label: 'Steps', color: '--chart-2', kind } as never
	});
	flushSync();
	const U = (await import('uplot')).default as unknown as ReturnType<typeof vi.fn>;
	const [opts] = U.mock.calls.at(-1)! as [
		{ series: { stroke: string; fill?: string; width?: number }[] }
	];
	expect(opts.series[1].stroke).toBe('#7fa8e0');
	expect(opts.series[1].fill).toBe(kind === 'bars' ? '#7fa8e0' : undefined);
	expect(opts.series[1].width).toBe(width);
	document.documentElement.removeAttribute('style');
});

test('a band arriving after the first build rebuilds the plot, a new band value does not', async () => {
	// spec: health / Heart chart cards / HRV band
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
	const p = $state<Record<string, unknown>>({ dates: ['2026-01-01'], values: [1], label: 'HRV' });
	m = mount(WellnessChart, { target: document.body, props: p as never });
	flushSync();
	const U = (await import('uplot')).default as unknown as ReturnType<typeof vi.fn>;
	const before = U.mock.calls.length;
	p.band = { low: 1, high: 2 };
	flushSync();
	expect(U.mock.calls.length).toBe(before + 1);
	p.band = { low: 2, high: 3 };
	flushSync();
	expect(U.mock.calls.length).toBe(before + 1);
});

type Opts = {
	height: number;
	legend: { show: boolean };
	series: { dash?: number[]; stroke?: string }[];
	hooks: { setCursor: ((u: { cursor: { idx?: number | null }; data: unknown }) => void)[] };
};

// 27 December 2026 is today: two past days, then 14 projected ones up to 10 January 2027
async function projected(onhover?: (date: string | null) => void) {
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
	const days = ['2026-12-26', '2026-12-27'].map((date) => ({ ...day, date, ctl: 50 }));
	const projection = Array.from({ length: 14 }, (_, i) => ({
		...day,
		date: new Date(Date.UTC(2026, 11, 28 + i)).toISOString().slice(0, 10),
		ctl: 49 - i
	}));
	m = mount(FitnessChart, { target: document.body, props: { days, projection, onhover } as never });
	flushSync();
	const U = (await import('uplot')).default as unknown as ReturnType<typeof vi.fn>;
	const [opts, data] = U.mock.calls.at(-1)! as [Opts, (number | null)[][]];
	return { opts, data };
}

test('two weeks ahead: solid lines end today, dashed lines run on', async () => {
	// spec: dashboard / Projected form on the chart / Two weeks ahead
	const { opts, data } = await projected();
	const iso = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
	expect(iso(data[0].at(-1)!)).toBe('2027-01-10');
	for (const i of [1, 2, 3]) {
		expect(opts.series[i].dash).toBeUndefined();
		expect(data[i].slice(2)).toEqual(Array<null>(14).fill(null));
		expect(data[i][1]).not.toBeNull();
		expect(opts.series[i + 3].dash).toEqual([6, 5]);
		expect(opts.series[i + 3].stroke).toBe(opts.series[i].stroke);
		expect(data[i + 3][0]).toBeNull();
		expect(data[i + 3][1]).toBe(data[i][1]); // joined at today's done value
	}
	expect(data[7]).toEqual([1, 1, ...Array<null>(14).fill(null)]); // load bars stay past only
});

test('nothing planned: the falling values reach the chart unchanged', async () => {
	// spec: dashboard / Projected form on the chart / Nothing planned
	const { data } = await projected();
	expect(data[4].slice(2)).toEqual(Array.from({ length: 14 }, (_, i) => 49 - i));
});

test('one widget without legend: 200 px and no legend', async () => {
	// spec: dashboard / Fitness chart / One widget without legend
	const { opts } = await projected();
	expect(opts.legend).toEqual({ show: false });
	expect(opts.height).toBe(200);
});

test('the cursor hook reports the hovered day and null when the pointer leaves', async () => {
	// spec: dashboard / Chart hover drives the tiles / Pointer leaves the chart
	const onhover = vi.fn();
	const { opts, data } = await projected(onhover);
	const [hook] = opts.hooks.setCursor;
	hook({ cursor: { idx: 3 }, data });
	hook({ cursor: { idx: null }, data });
	expect(onhover.mock.calls).toEqual([['2026-12-29'], [null]]);
});

test('the fitness chart takes the height of its box, never under 200 px', async () => {
	// spec: dashboard / Equal column heights / One height in the first row
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	let box: HTMLElement | undefined;
	let fire = () => {};
	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(cb: () => void) {
				fire = cb;
			}
			observe(el: HTMLElement) {
				box = el;
			}
			disconnect() {}
		}
	);
	m = mount(FitnessChart, { target: document.body, props: { days: [day] } as never });
	flushSync();
	const U = (await import('uplot')).default as unknown as ReturnType<typeof vi.fn>;
	const plot = U.mock.results.at(-1)!.value as { setSize: ReturnType<typeof vi.fn> };
	for (const [boxHeight, height] of [
		[320, 320],
		[120, 200]
	]) {
		Object.defineProperty(box!, 'clientHeight', { value: boxHeight, configurable: true });
		fire();
		expect(plot.setSize).toHaveBeenLastCalledWith(expect.objectContaining({ height }));
	}
});
