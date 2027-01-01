import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

vi.mock('uplot', () => {
	const U = vi.fn(function (_opts: object, data: unknown) {
		const u = {
			data,
			scales: { x: {} },
			setSize: vi.fn(),
			destroy: vi.fn(),
			setData: vi.fn((d: unknown) => (u.data = d))
		};
		return u;
	}) as unknown as { paths: object };
	U.paths = { spline: () => () => null, bars: () => () => null };
	return { default: U };
});
vi.mock('#lib/WellnessChart.svelte', async () => ({
	default: (await import('../ChartStub.test.svelte')).default
}));
vi.mock('#lib/SleepChart.svelte', async () => ({
	default: (await import('../ChartStub.test.svelte')).default
}));

import uPlot from 'uplot';
import { dayStart } from '#lib/chart-scales.js';
import Page from './+page.svelte';

const RUN = [
	{ date: '2019-10-04', value: 50 },
	{ date: '2025-12-31', value: 58 },
	{ date: '2026-01-01', value: 57 },
	{ date: '2026-12-01', value: 57.2 },
	{ date: '2026-12-02', value: 57.4 }
];
const RIDE = [
	{ date: '2025-12-31', value: 60 },
	{ date: '2026-12-10', value: 59 }
];
type Series = {
	label: string;
	stroke: string;
	value: (u: object, v: number | null, i: number, at: number | null) => string;
	gaps: (u: object, i: number) => number[][];
	points: { filter: (u: object, i: number) => number[] };
};
type Data = (number | null)[][];
type Plot = { data: Data };
const U = uPlot as unknown as ReturnType<typeof vi.fn>;
const series = () => (U.mock.calls.at(-1)![0] as { series: Series[] }).series.slice(1);
const data = () => (U.mock.results.at(-1)!.value as Plot).data;

let history: object | null;
let m: object;
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 31, 12) });
	history = { run: RUN, ride: RIDE };
	U.mockClear();
	document.documentElement.style.setProperty('--sport-run', '#000001');
	document.documentElement.style.setProperty('--sport-ride', '#000002');
	vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {} }));
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
	const answers: [string, () => unknown][] = [
		['/api/performance/vo2max', () => history],
		['/api/performance', () => ({ vo2max_run: null, vo2max_ride: null, races: [] })],
		['/api/wellness/recovery', () => ({ hrv_range: null, sleep: null })],
		['/api/wellness/series', () => []],
		['/api/check-ins', () => []]
	];
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => {
			const body = answers.find(([p]) => url.startsWith(p))![1]();
			return Promise.resolve({ ok: body !== null, status: 500, json: () => Promise.resolve(body) });
		})
	);
});
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
	document.documentElement.removeAttribute('style');
	vi.useRealTimers();
	vi.unstubAllGlobals();
});
const card = () => document.querySelector<HTMLElement>('.vo2max-history');
const text = () => document.body.textContent ?? '';
const render = async () => {
	m = mount(Page, { target: document.body });
	flushSync();
	await vi.waitFor(() => expect(document.querySelector('.skeleton')).toBeNull());
	await new Promise((r) => queueMicrotask(() => r(null)));
	flushSync();
};
const pick = (group: string, label: string) => {
	[...document.querySelectorAll<HTMLElement>(`[aria-label="${group}"] button`)]
		.find((b) => b.textContent.trim() === label)!
		.click();
	flushSync();
};
const RANGE = 'VO2 max history range';

test('two sports: a line for each in its color, on the days with a reading', async () => {
	// spec: health / VO2 max history card / Two sports
	await render();
	expect(card()!.textContent).toContain('VO2 max history');
	expect(series().map((s) => [s.label, s.stroke])).toEqual([
		['Running', '#000001'],
		['Cycling', '#000002']
	]);
	expect(data()[1]).toEqual([50, 58, 57, 57.2, 57.4, null]);
	expect(data()[2]).toEqual([null, 60, null, null, null, 59]);
});

test('only running', async () => {
	// spec: health / VO2 max history card / Only running
	history = { run: RUN, ride: [] };
	await render();
	expect(series().map((s) => s.label)).toEqual(['Running']);
});

test('every day shows a value for both sports', async () => {
	// spec: health / VO2 max history card / Pick a reading
	await render();
	const [run, ride] = series();
	const u = { data: data() };
	const at = (day: string) => {
		const i = data()[0].indexOf(dayStart(day));
		return [run.value(u, data()[1][i], 1, i), ride.value(u, data()[2][i], 2, i)];
	};
	expect(at('2026-12-02')).toEqual(['57.4', '60']); // the last cycling reading before it
	expect(at('2026-12-10')).toEqual(['57.4', '59']);
	expect(at('2019-10-04')).toEqual(['50', '60']); // no cycling reading yet: the first one
	expect(run.value(u, null, 1, null)).toBe('–');
});

test('a long break is a gap also with readings of the other sport between', async () => {
	// spec: health / Gaps in VO2 max history / Long break
	await render();
	const u = { data: data(), valToPos: (v: number) => v };
	const at = (d: string) => dayStart(d);
	expect(series()[1].gaps(u, 2)).toEqual([[at('2025-12-31'), at('2026-12-10')]]);
	expect(series()[1].points.filter(u, 2)).toEqual([1, 5]);
});

test('no history, no card', async () => {
	// spec: health / VO2 max history card / No history
	history = { run: [], ride: [] };
	await render();
	expect(fetch).toHaveBeenCalledWith('/api/performance/vo2max');
	expect(card()).toBeNull();
	expect(text()).not.toContain('VO2 max history');
});

test('history cannot be loaded', async () => {
	// spec: health / VO2 max history card / History cannot be loaded
	history = null;
	await render();
	await vi.waitFor(() => expect(text()).toContain('Could not load the VO2 max history.'));
	expect(card()).toBeNull();
	expect(document.querySelectorAll('[data-metric]')).toHaveLength(6);
});

test('its own range: all at first, then last month and one year', async () => {
	// spec: health / VO2 max history range / All at first
	await render();
	expect(card()!.querySelector('button.on')?.textContent.trim()).toBe('All');
	expect(data()[0][0]).toBe(dayStart('2019-10-04'));
	// spec: health / VO2 max history range / Last month
	pick(RANGE, 'Last month');
	expect(data()[0]).toEqual(['2026-12-02', '2026-12-10'].map(dayStart));
	// spec: health / VO2 max history range / One year
	pick(RANGE, '1 year');
	expect(data()[0]).toEqual(['2026-01-01', '2026-12-01', '2026-12-02', '2026-12-10'].map(dayStart));
	expect(U).toHaveBeenCalledTimes(1); // zoomed, not rebuilt
});

test('the page range leaves the history alone', async () => {
	// spec: health / VO2 max history range / Page range changed
	await render();
	const before = data();
	pick('Range', '90 days');
	await vi.waitFor(() =>
		expect(fetch).toHaveBeenCalledWith('/api/wellness/series?from=2026-10-03&to=2026-12-31')
	);
	flushSync();
	expect(data()).toBe(before);
	expect(U).toHaveBeenCalledTimes(1);
});

test('a range without a reading says so, and the others can still be picked', async () => {
	// spec: health / VO2 max history range / Range without a reading
	history = { run: [{ date: '2026-11-16', value: 57 }], ride: [] };
	await render();
	pick(RANGE, 'Last month');
	expect(card()!.textContent).toContain('No VO2 max in this range');
	pick(RANGE, 'All');
	expect(card()!.textContent).not.toContain('No VO2 max in this range');
	expect(data()[1]).toEqual([57]);
});

// manual: health / VO2 max history range / Years on a phone (measured in a browser, task 4.1)
