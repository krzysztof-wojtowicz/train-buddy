import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

const plots: {
	setData: ReturnType<typeof vi.fn>;
	setScale: ReturnType<typeof vi.fn>;
}[] = [];
vi.mock('uplot', () => {
	const U = vi.fn(function (_opts: unknown, data: unknown[]) {
		const p = {
			setSize: vi.fn(),
			destroy: vi.fn(),
			setData: vi.fn(),
			setScale: vi.fn(),
			scales: {
				x: { min: 1, max: 2 },
				y: { min: 0, max: 10, range: (_u: unknown, _a: number, b: number) => [0, b] }
			},
			series: data.map(() => ({ scale: 'y' })),
			data: [[1, 2]]
		};
		plots.push(p);
		return p;
	}) as unknown as { paths: object };
	U.paths = { spline: () => () => null, bars: () => () => null };
	return { default: U };
});

import Page from './+page.svelte';

const day = (date: string) => ({
	date,
	hrv: 50,
	resting_hr: 50,
	sleep_s: 25000,
	sleep_score: 80,
	sleep_quality: 2,
	steps: 5000,
	floors: 4
});
const RECOVERY = {
	hrv_7d: 52,
	hrv_mean_60d: 52,
	hrv_sd_60d: 6,
	hrv_range: { low: 46, high: 58, source: 'baseline' },
	rhr_7d: 50,
	rhr_mean_60d: 49,
	rhr_sd_60d: 2,
	sleep: null
};

let m: object;
let raf: ReturnType<typeof vi.fn>;
beforeEach(() => {
	plots.length = 0;
	raf = vi.fn(() => 1);
	vi.stubGlobal('requestAnimationFrame', raf);
	vi.stubGlobal('cancelAnimationFrame', vi.fn());
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) =>
			Promise.resolve({
				ok: true,
				json: () =>
					Promise.resolve(
						url.startsWith('/api/wellness/series')
							? url.includes('from=2026-11-24')
								? [day('2026-12-22'), day('2026-12-23')]
								: [day('2025-12-25'), day('2026-12-22'), day('2026-12-23')]
							: url.startsWith('/api/check-ins')
								? []
								: url.startsWith('/api/performance/')
									? { run: [], ride: [] }
									: url.startsWith('/api/performance')
										? { vo2max_run: null, vo2max_ride: null, races: [] }
										: RECOVERY
					)
			})
		)
	);
});
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

const open = async (reduced: boolean) => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 12) });
	vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
	m = mount(Page, { target: document.body });
	flushSync();
	await vi.waitFor(() => expect(plots).toHaveLength(5));
	[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')]
		.find((b) => b.textContent === '1 year')!
		.click();
	await vi.waitFor(() => expect(plots[0].setData).toHaveBeenCalled());
};

test('charts zoom out to the new range', async () => {
	// spec: health / Smooth range change on Health / Charts zoom out
	await open(false);
	expect(plots).toHaveLength(5); // same plots, none rebuilt
	expect(raf).toHaveBeenCalled();
	expect(plots[0].setData).toHaveBeenCalledWith(expect.anything(), false); // grown first, animated after
});

test('reduced motion updates the charts immediately', async () => {
	// spec: health / Smooth range change on Health / Reduced motion on Health
	await open(true);
	expect(plots).toHaveLength(5);
	expect(plots.every((p) => p.setScale.mock.calls.length === 0)).toBe(true);
	expect(plots[0].setData).toHaveBeenCalledOnce();
});

test('bar charts tween their y scale with x and keep it after the animation', async () => {
	// spec: health / Smooth range change on Health / Bar charts animate
	await open(false);
	for (const ts of [0, 400]) {
		const frames = raf.mock.calls.map(([cb]) => cb as (t: number) => void);
		raf.mockClear();
		frames.forEach((cb) => cb(ts));
	}
	for (const i of [2, 3, 4]) {
		// sleep, steps and floors
		const scales = plots[i].setScale.mock.calls.map(([k]) => k as string);
		expect(scales).toContain('x');
		expect(scales).toContain('y');
	}
	expect(raf).not.toHaveBeenCalled(); // nothing left to animate: no further scale change
});
