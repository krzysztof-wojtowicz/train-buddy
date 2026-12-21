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
