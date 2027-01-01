import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

vi.mock('uplot', () => {
	const U = vi.fn(function () {
		return { setSize: vi.fn(), destroy: vi.fn(), setData: vi.fn(), scales: { x: {} } };
	}) as unknown as { paths: object };
	U.paths = { spline: () => () => null };
	return { default: U };
});

vi.mock('#lib/WellnessChart.svelte', async () => ({
	default: (await import('../ChartStub.test.svelte')).default
}));
vi.mock('#lib/SleepChart.svelte', async () => ({
	default: (await import('../ChartStub.test.svelte')).default
}));

import Page from './+page.svelte';
import type { CheckIn } from '#lib/api.js';
import CheckInChart from '#lib/CheckInChart.svelte';
import { addDays } from '#lib/locale.js';

let m: object;
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
	vi.useRealTimers();
	vi.unstubAllGlobals();
	document.documentElement.removeAttribute('style');
});

const row = (date: string, o: Partial<CheckIn> = {}): CheckIn => ({
	date,
	energy: 4,
	alcohol: null,
	soreness: 2,
	stress: 3,
	mood: 4,
	note: '',
	updated_at: null,
	...o
});
type Opts = {
	scales: { y: { range: [number, number] } };
	series: { label: string; stroke: string; value: (u: null, v: number | null) => string }[];
};
const stubBrowser = () => {
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		}
	);
};
const uplot = async () => (await import('uplot')).default as unknown as ReturnType<typeof vi.fn>;
const render = async (n: number, rows: (i: number) => CheckIn | undefined = () => row('x')) => {
	stubBrowser();
	for (const i of [1, 3, 4, 5])
		document.documentElement.style.setProperty(`--chart-${i}`, `#00000${i}`);
	const dates = Array.from({ length: n }, (_, i) => addDays('2026-01-01', i));
	m = mount(CheckInChart, {
		target: document.body,
		props: { dates, rows: dates.map((_, i) => rows(i)) }
	});
	flushSync();
	const U = await uplot();
	const [opts, data] = U.mock.calls.at(-1)! as [Opts, (number | null)[][]];
	return { opts, data };
};

test('four lines in different colors on a fixed scale', async () => {
	// spec: health / Check-in card / Four lines
	const { opts } = await render(7);
	const lines = opts.series.slice(1);
	expect(lines.map((s) => s.label)).toEqual(['Energy', 'Soreness', 'Stress', 'Mood']);
	expect(new Set(lines.map((s) => s.stroke)).size).toBe(4);
	const [low, high] = opts.scales.y.range;
	expect(low).toBeLessThanOrEqual(0.9);
	expect(high).toBeGreaterThanOrEqual(5.1);
	expect(document.body.textContent).not.toContain('7-day averages');
});

test('equal answers: the lines are apart and both read 4', async () => {
	// spec: health / Check-in card / Equal answers
	const { opts, data } = await render(3);
	const [energy, mood] = [data[1][0]!, data[4][0]!];
	expect(energy).not.toBe(mood);
	for (const v of [energy, mood]) expect(Math.abs(v - 4)).toBeLessThan(0.101);
	expect([opts.series[1].value(null, energy), opts.series[4].value(null, mood)]).toEqual([
		'4',
		'4'
	]);
});

test.each([
	[31, false],
	[32, true]
])('%i days: averaged %s', async (n, long) => {
	// spec: health / Check-in card / Long range
	const { opts, data } = await render(n, (i) => row('x', { energy: i % 2 ? 4 : 2 }));
	// raw answers are shifted by at most 0.1, averages are not shifted
	if (long) expect([data[1][1], data[4][1]]).toEqual([3, 4]);
	else expect(data[1][1]).toBeCloseTo(4.1);
	expect(opts.series[1].value(null, 20 / 7)).toBe(long ? '2.9' : '3');
	expect(document.body.textContent?.includes('7-day averages')).toBe(long);
});

test('a missing day or answer leaves a gap', async () => {
	// spec: health / Check-in card / Missing day
	const { data } = await render(7, (i) =>
		i === 2 ? undefined : row('x', { mood: i === 4 ? null : 4 })
	);
	expect(data[1][2]).toBeNull();
	expect(data[4][2]).toBeNull();
	expect(data[4][4]).toBeNull();
	expect(data[1][4]).not.toBeNull();
});

test('the chart reports the day under the cursor', async () => {
	// spec: health / Check-in note of a day / Day with a note
	stubBrowser();
	const onday = vi.fn();
	m = mount(CheckInChart, {
		target: document.body,
		props: { dates: ['2026-01-01'], rows: [], onday }
	});
	flushSync();
	const { hooks } = (await uplot()).mock.calls.at(-1)![0] as {
		hooks: { setCursor: ((u: object) => void)[] };
	};
	hooks.setCursor[0]({ cursor: { idx: 0 } });
	hooks.setCursor[0]({ cursor: { idx: null } });
	expect(onday.mock.calls).toEqual([[0], [null]]);
});

test('on the page each check-in lands on its own day, and a new range reuses the chart', async () => {
	// spec: health / Check-in card / Missing day, Long range
	// the week holds the end of European summer time
	vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 28, 12) });
	stubBrowser();
	const answers: Record<string, unknown> = {
		'/api/wellness/series': [],
		'/api/wellness/recovery': { hrv_range: null, sleep: null },
		'/api/performance/vo2max': { run: [], ride: [] },
		'/api/performance': { vo2max_run: null, vo2max_ride: null, races: [] },
		'/api/check-ins': [row('2026-10-22'), row('2026-10-26'), row('2026-10-28')]
	};
	vi.stubGlobal('fetch', (url: string) =>
		Promise.resolve({ ok: true, json: () => Promise.resolve(answers[url.split('?')[0]]) })
	);
	const U = await uplot();
	U.mockClear();
	m = mount(Page, { target: document.body });
	await vi.waitFor(() => expect(U).toHaveBeenCalledTimes(1));
	const data = U.mock.calls[0][1] as (number | null)[][];
	expect(data[1].map((v) => v !== null)).toEqual([true, false, false, false, true, false, true]);

	[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')]
		.find((b) => b.textContent === '90 days')!
		.click();
	const { setData } = U.mock.results[0].value as {
		setData: ReturnType<typeof vi.fn<(d: unknown[][]) => void>>;
	};
	await vi.waitFor(() => expect(setData.mock.lastCall?.[0][0]).toHaveLength(90));
	flushSync();
	expect(U).toHaveBeenCalledTimes(1);
	expect(document.body.textContent).toContain('7-day averages');
});
