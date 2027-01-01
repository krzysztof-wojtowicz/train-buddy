import { expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import uPlot from 'uplot';
import { isolated } from './chart-scales';
import { axis, cursor, dateAxis, dateSeries, line, ease, lerpWindow, zoomTo } from './chart-style';

vi.stubGlobal('document', { documentElement: {} });
vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => ' x ' }));

test('spec: app-shell / Chart style / Idle chart (smoothed lines, no grid, no point markers)', () => {
	const l = line('#f00');
	expect(l.paths).toBeTypeOf('function');
	expect(l.points?.show).toBe(false);
	expect(l.stroke).toBe('#f00');
	const a = axis();
	expect(a.grid?.show).toBe(false);
	expect(a.ticks?.show).toBe(false);
});

test('spec: app-shell / Chart style / Hover (vertical line and filled dots only, no horizontal line)', () => {
	const c = cursor();
	expect(c.y).toBe(false);
	expect(c.x).not.toBe(false);
	expect(c.points?.show).not.toBe(false);
	const u = { series: [{}, { stroke: '#0f0' }] } as unknown as uPlot;
	expect((c.points!.fill as (u: uPlot, i: number) => string)(u, 1)).toBe('#0f0');
});

test('extra options override the defaults', () => {
	expect(line('#f00', { width: 3 }).width).toBe(3);
	expect(cursor({ sync: { key: 'k' } }).sync?.key).toBe('k');
});

test('spec: app-shell / Chart style / Isolated value (a series can re-enable points with an isolated filter)', () => {
	const filter = () => [1];
	const l = line('#f00', { points: { show: true, filter } });
	expect(l.points?.show).toBe(true);
	expect(l.points?.filter).toBe(filter);
	expect(isolated([null, 5, null])).toEqual([1]);
});

test('spec: app-shell / Chart style / Hover (tokens.css styles the vertical cursor line)', () => {
	const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
	expect(css).toMatch(/\.u-cursor-x\s*{[^}]*border-right-style:\s*solid/);
});

test('spec: app-shell / Chart style / Hover (dot color resolves a function stroke, and bar series get no visible dot)', () => {
	const fill = cursor().points!.fill as (u: uPlot, i: number) => string;
	const u = {
		series: [
			{},
			{ stroke: () => '#0f0', fill: () => null },
			{ stroke: () => '#00f', fill: () => '#00f' }
		]
	} as unknown as uPlot;
	expect(fill(u, 1)).toBe('#0f0');
	expect(fill(u, 2)).toBe('transparent');
	expect(cursor().points).toMatchObject({ size: 10, width: 0 });
});

test.each([
	[86400, '14 Dec'],
	[30 * 86400, 'Dec'],
	[365 * 86400, '2026'],
	[730 * 86400, '2026']
])(
	'spec: dashboard / Fitness chart / Dates without time (axis labels at increment %i)',
	(incr, expected) => {
		const a = dateAxis();
		expect((a.incrs as number[]).every((i) => i >= 86400)).toBe(true);
		const t = Date.parse('2026-12-14T12:00:00Z') / 1000;
		const [label] = (a.values as (...a: unknown[]) => string[])({}, [t], 0, 0, incr);
		expect(label).toContain(expected);
		expect(label).not.toMatch(/:/);
	}
);

test('month labels name each new year, also when no step lands on January', () => {
	const at = ['2024-04-01', '2024-10-01', '2025-04-01', '2025-10-01'].map(
		(d) => Date.parse(`${d}T12:00:00Z`) / 1000
	);
	const values = dateAxis().values as (...a: unknown[]) => string[];
	expect(values({}, at, 0, 0, 182 * 86400)).toEqual(['Apr', 'Oct', 'Apr 2025', 'Oct']);
});

test('spec: dashboard / Fitness chart / Dates without time (hover shows the day only)', () => {
	const v = dateSeries().value as (u: uPlot, v: number) => string;
	expect(v({} as uPlot, Date.parse('2026-12-14T12:00:00Z') / 1000)).toBe('Mon 14 Dec 2026');
});

test('lines are 2.25 wide', () => {
	expect(line('#f00').width).toBe(2.25);
});

test('lerpWindow and ease interpolate from start to end', () => {
	expect(lerpWindow([0, 10], [10, 30], 0.5)).toEqual([5, 20]);
	expect([ease(0), ease(0.5), ease(1)]).toEqual([0, 0.5, 1]);
	expect(ease(0.25)).toBeLessThan(0.25);
});

const setup = (reduced: boolean, min: number, max: number, len: number) => {
	let frame = 0;
	const q = new Map<number, FrameRequestCallback>();
	vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (q.set(++frame, cb), frame));
	vi.stubGlobal('cancelAnimationFrame', (id: number) => q.delete(id));
	const setData = vi.fn();
	const u = {
		scales: { x: { min, max } },
		data: [Array(len).fill(0)],
		setData,
		setScale: vi.fn((_k: string, r: { min: number; max: number }) => (u.scales.x = r))
	};
	const run = (ts: number) => {
		const cbs = [...q.values()];
		q.clear();
		cbs.forEach((cb) => cb(ts));
	};
	return { u: u as unknown as uPlot, x: () => u.scales.x, setData, setScale: u.setScale, run, q };
};
const days = (n: number) =>
	[Array.from({ length: n }, (_, i) => 1000 + i * 10)] as uPlot.AlignedData;

test('spec: dashboard / Animated range change / Range grows zooms out', () => {
	const { u, x, setData, run } = setup(false, 1900, 2000, 11);
	zoomTo(u, days(31));
	expect(setData).toHaveBeenCalledWith(expect.anything(), false);
	run(0);
	run(175);
	const mid = x();
	expect(mid.min).toBeGreaterThan(1000);
	expect(mid.min).toBeLessThan(1900);
	run(350);
	expect(x()).toEqual({ min: 1000, max: 1300 });
});

test('spec: dashboard / Animated range change / Range shrinks zooms in', () => {
	const { u, x, setData, run } = setup(false, 1000, 1300, 31);
	zoomTo(u, days(11));
	expect(setData).not.toHaveBeenCalled();
	run(0);
	run(350);
	expect(setData).toHaveBeenCalledOnce();
	expect(x()).toEqual({ min: 1000, max: 1100 });
});

test('spec: dashboard / Animated range change / Reduced motion', () => {
	const { u, q, setData, setScale } = setup(true, 1000, 1300, 31);
	zoomTo(u, days(11));
	expect(setData).toHaveBeenCalledOnce();
	expect(setScale).not.toHaveBeenCalled();
	expect(q.size).toBe(0);
});

test('a range picked mid-animation cancels the previous loop', () => {
	const { u, x, setData, run, q } = setup(false, 1000, 1300, 31);
	zoomTo(u, days(11));
	zoomTo(u, days(21));
	expect(q.size).toBe(1);
	run(0);
	run(350);
	expect(setData).toHaveBeenCalledOnce();
	expect(x()).toEqual({ min: 1000, max: 1200 });
});

test.each([
	['empty next data', 1000, 1300, [[]] as uPlot.AlignedData],
	['unset scale', undefined as unknown as number, undefined as unknown as number, days(11)]
])('zoomTo sets data without animating on %s', (_n, min, max, next) => {
	const { u, q, setData, setScale } = setup(false, min, max, 31);
	zoomTo(u, next);
	expect(setData).toHaveBeenCalledOnce();
	expect(setScale).not.toHaveBeenCalled();
	expect(q.size).toBe(0);
});

test('spec: stats / Smooth range change of the Stats sections / Reduced motion on Stats', () => {
	// Stats charts zoom through zoomTo, so reduced motion shows the new range at once
	const { u, q, setData, setScale } = setup(true, 1000, 1300, 31);
	zoomTo(u, days(11));
	expect(setData).toHaveBeenCalledOnce();
	expect(setScale).not.toHaveBeenCalled();
	expect(q.size).toBe(0);
});

test('cursor and legend css rules', () => {
	const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
	// spec: app-shell / Chart style / Cursor keeps up with the pointer
	expect(css).not.toMatch(/\.u-cursor-(x|pt)[^{}]*{[^}]*transition/);
	// spec: app-shell / Stable chart legend / Legend stays put: a value never sizes its entry
	// uPlot wraps the entries in a tbody, so the row is that element, not the table
	expect(css).toMatch(/\.u-legend\.u-inline tbody\s*{[^}]*display:\s*flex/);
	expect(css).toMatch(/\.u-legend\.u-inline tr\s*{[^}]*min-width:\s*[\d.]+rem/);
	expect(css).toMatch(/\.u-legend \.u-value\s*{[^}]*contain:\s*inline-size/);
});

const withY = (reduced: boolean) => {
	const s = setup(reduced, 1000, 1300, 31);
	const u = s.u as unknown as {
		scales: Record<string, { min: number; max: number; range?: unknown }>;
		series: { scale?: string }[];
	};
	const sets: Record<string, { min: number; max: number }[]> = {};
	u.scales.y = { min: 0, max: 10, range: (_u: unknown, a: number, b: number) => [0, b * 1.1] };
	u.series = [{}, { scale: 'y' }];
	s.setScale.mockImplementation((k: string, r: { min: number; max: number }) => {
		(sets[k] ??= []).push(r);
		return (u.scales[k] = { ...u.scales[k], ...r });
	});
	const next = [days(11)[0], [0, 100, 50, 20, 20, 20, 20, 20, 20, 20, 20]] as uPlot.AlignedData;
	return { ...s, sets, next };
};

test('spec: app-shell / Data changes animate in place / Bars grow to new values', () => {
	// zoomTo tweens the y scale to the range of the new data and keeps it after the last frame
	const { u, run, sets, next, setData } = withY(false);
	zoomTo(u, next);
	run(0);
	run(175);
	const mid = sets.y.at(-1)!;
	expect(mid.max).toBeGreaterThan(11);
	expect(mid.max).toBeLessThan(110);
	run(350);
	expect(sets.y.at(-1)!.max).toBeCloseTo(110);
	expect(setData).toHaveBeenCalledOnce();
	const n = sets.y.length;
	run(400); // nothing queued after the last frame
	expect(sets.y.length).toBe(n);
});

test('spec: app-shell / Data changes animate in place / Reduced motion', () => {
	const { u, setScale, setData, next } = withY(true);
	zoomTo(u, next);
	expect(setData).toHaveBeenCalledOnce();
	expect(setScale).not.toHaveBeenCalled();
});
