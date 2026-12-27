// @vitest-environment happy-dom
// The touch plugin on the real uPlot: only the canvas, which happy-dom lacks, is stubbed.
import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import uPlot from 'uplot';
import { cursor, touch } from '../lib/chart-style';
import FitnessChart from '../lib/FitnessChart.svelte';

const ctx: object = new Proxy(
	{},
	{ get: (_, k) => (k === 'measureText' ? () => ({ width: 0 }) : () => ctx) }
);
vi.hoisted(() => {
	const Path = class {
		moveTo() {}
		lineTo() {}
		bezierCurveTo() {}
		rect() {}
		arc() {}
		closePath() {}
	};
	vi.stubGlobal('Path2D', Path);
});
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);

const plots: uPlot[] = [];
afterEach(() => {
	for (const u of plots.splice(0)) u.destroy();
	document.body.innerHTML = '';
});

const chart = async () => {
	const seen: (number | null | undefined)[] = [];
	const u = new uPlot(
		{
			width: 400,
			height: 200,
			cursor: cursor({ sync: { key: 'k' } }),
			plugins: [touch()],
			scales: { x: { time: false } },
			series: [{}, { stroke: 'red' }],
			hooks: { setCursor: [(p) => seen.push(p.cursor.idx)] }
		},
		[
			[0, 1, 2, 3, 4],
			[1, 2, 3, 4, 5]
		],
		document.body
	);
	plots.push(u);
	await Promise.resolve(); // uPlot lays out in a microtask
	u.over.getBoundingClientRect = () =>
		({ left: 0, top: 0, width: u.over.clientWidth || 300, height: 100 }) as DOMRect;
	return { u, seen };
};
const pointer = (el: Element, type: string, clientX = 0) =>
	el.dispatchEvent(
		new PointerEvent(type, { clientX, clientY: 50, pointerType: 'touch', bubbles: true })
	);

test('drag a finger along a chart before any mouse event: synced charts follow', async () => {
	// spec: activity-analysis / Charts synchronized with the map / Drag a finger along a chart
	const errors: unknown[] = [];
	const onError = (e: ErrorEvent) => errors.push(e.error);
	window.addEventListener('error', onError);
	const a = await chart();
	const b = await chart();
	pointer(a.u.over, 'pointerdown', 150);
	pointer(a.u.over, 'pointermove', 300);
	window.removeEventListener('error', onError);
	expect(errors).toEqual([]);
	expect(a.u.cursor.idx).toBe(4);
	expect(b.u.cursor.idx).toBe(4);
	expect(b.seen.at(-1)).toBe(4); // the hook that moves the map and the tiles
	expect(b.u.root.classList.contains('u-picked')).toBe(true);
	pointer(document.body, 'pointerdown');
	expect([a.u.cursor.idx, b.u.cursor.idx]).toEqual([null, null]);
	expect(b.u.root.classList.contains('u-picked')).toBe(false);
});

test('finger on the fitness chart', async () => {
	// spec: dashboard / Chart hover drives the tiles / Finger on the chart
	const onhover = vi.fn();
	const days = [14, 15, 16].map((d) => ({
		date: `2026-12-${d}`,
		ctl: 45,
		atl: 50,
		tsb: -5,
		load: 84,
		moving_time_s: 0,
		hrv: null,
		resting_hr: null,
		sleep_s: null
	}));
	const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
	const chart = mount(FitnessChart, { target: document.body, props: { days, onhover } });
	flushSync();
	await Promise.resolve();
	const over = document.querySelector<HTMLElement>('.u-over')!;
	over.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 100 }) as DOMRect;
	pointer(over, 'pointerdown', 0);
	pointer(over, 'pointermove', 300);
	pointer(over, 'pointerup', 300);
	expect(onhover).toHaveBeenLastCalledWith('2026-12-16');
	pointer(document.body, 'pointerdown');
	expect(onhover).toHaveBeenLastCalledWith(null);
	await unmount(chart);
	width.mockRestore();
});
