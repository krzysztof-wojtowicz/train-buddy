import { afterEach, expect, test, vi } from 'vitest';
import uPlot from 'uplot';
import { bandRange, dayPad, dayStart } from '#lib/chart-scales.js';
import { dateAxis, dateSeries } from '#lib/chart-style.js';

const TZ = process.env.TZ;
afterEach(() => {
	// assigning undefined would set the string "undefined"
	if (TZ === undefined) delete process.env.TZ;
	else process.env.TZ = TZ;
	vi.restoreAllMocks();
});

const week = (first: string) =>
	Array.from({ length: 7 }, (_, i) =>
		new Date(Date.parse(first) + i * 86400000).toISOString().slice(0, 10)
	);

// happy-dom has no canvas; uPlot only needs the calls to go nowhere
const noCanvas = () => {
	const ctx: unknown = new Proxy(
		{ measureText: () => ({ width: 0 }) },
		{ get: (t, k) => (k in t ? t[k as 'measureText'] : () => ctx) }
	);
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
	vi.stubGlobal('Path2D', class {});
	Object.assign(Path2D.prototype, {
		moveTo() {},
		lineTo() {},
		rect() {},
		arc() {},
		closePath() {}
	});
};

test.each([
	['Europe/Warsaw', '2026-03-26'],
	['Europe/Warsaw', '2026-10-22'],
	['America/New_York', '2026-03-05'],
	['America/New_York', '2026-10-29'],
	['America/Los_Angeles', '2026-12-28'],
	['Pacific/Auckland', '2026-04-02']
])('uPlot puts one day tick under each bar: %s from %s', ticksUnderBars);

async function ticksUnderBars(tz: string, first: string) {
	// spec: health / Heart chart cards (day labels)
	process.env.TZ = tz;
	noCanvas();
	const dates = week(first);
	const xs = dates.map(dayStart);
	const x = dateAxis();
	const values = x.values as (...a: unknown[]) => string[];
	let ticks: number[] = [];
	let labels: string[] = [];
	x.values = (...a: unknown[]) => {
		ticks = a[1] as number[];
		return (labels = values(...a));
	};
	const series = dateSeries();
	const plot = new uPlot(
		{
			width: 900,
			height: 200,
			scales: { x: { range: dayPad } },
			axes: [x, {}],
			series: [series, {}]
		},
		[xs, dates.map(() => 1)],
		document.body
	);
	await Promise.resolve();
	const day = (d: string) => Number(d.slice(8));
	expect(labels.map((l) => parseInt(l))).toEqual(dates.map(day));
	expect(ticks).toEqual(xs);
	const hover = series.value as (u: unknown, v: number) => string;
	expect(xs.map((t) => parseInt(hover(null, t).split(' ')[1]))).toEqual(dates.map(day));
	plot.destroy();
}

test('a range without any value still holds the normal band', async () => {
	// spec: health / Heart chart cards / Missing days
	noCanvas();
	const band = { low: 46, high: 58 };
	const plot = new uPlot(
		{
			width: 400,
			height: 120,
			scales: { y: { range: (_u, min, max) => bandRange(min, max, band) } },
			series: [{}, {}]
		},
		[week('2026-12-21').map(dayStart), Array(7).fill(null)],
		document.body
	);
	await Promise.resolve();
	expect(plot.scales.y.min).toBeLessThanOrEqual(band.low);
	expect(plot.scales.y.max).toBeGreaterThanOrEqual(band.high);
	plot.destroy();
});
