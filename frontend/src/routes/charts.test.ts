import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

vi.mock('uplot', () => {
	const U = vi.fn(function () {
		return { setSize: vi.fn(), destroy: vi.fn() };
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
	['wellness', WellnessChart, { dates: ['2026-01-01'], values: [1], label: 'HRV', unit: 'ms' }],
	['fitness', FitnessChart, { days: [day] }]
];

test.each(
	charts.flatMap(([n, c, p]) => [
		[n, c, p, false, 1],
		[n, c, p, true, 0]
	])
)(
	'spec: dashboard / Animated range change (%s, reduced motion %s)',
	(_n, comp, props, reduced, calls) => {
		const animate = vi.fn();
		HTMLElement.prototype.animate = animate;
		vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
		vi.stubGlobal(
			'ResizeObserver',
			class {
				observe() {}
				disconnect() {}
			}
		);
		m = mount(comp as typeof WellnessChart, { target: document.body, props: props as never });
		flushSync();
		expect(animate).toHaveBeenCalledTimes(calls);
	}
);
