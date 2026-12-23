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
