// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import uPlot from 'uplot';
import { touch } from './chart-style';

vi.mock('uplot', () => ({ default: class {} }));

type Hook = (u: uPlot) => void;
const setCursor = vi.fn();
let u: uPlot;
let hooks: Record<'init' | 'setCursor' | 'destroy', Hook>;

const chart = () => {
	const root = document.createElement('div');
	const over = root.appendChild(document.createElement('div'));
	document.body.appendChild(root);
	over.getBoundingClientRect = () => ({ left: 10, top: 20, width: 300, height: 100 }) as DOMRect;
	u = { root, over, setCursor, cursor: { idx: null } } as unknown as uPlot;
	hooks = touch().hooks as typeof hooks;
	hooks.init(u);
};
const pointer = (el: EventTarget, type: string, x = 0, y = 0, pointerType = 'touch') =>
	el.dispatchEvent(
		new PointerEvent(type, { clientX: x, clientY: y, pointerType, pointerId: 1, bubbles: true })
	);
const at = (left: number, top: number) => [{ left, top }, true, true]; // hook and sync both fire
const cleared = at(-10, -10);

beforeEach(chart);
afterEach(() => {
	hooks.destroy(u);
	setCursor.mockClear();
	document.body.innerHTML = '';
});

test('drag along a chart', () => {
	// spec: app-shell / Charts follow a finger / Drag along a chart
	// spec: activity-analysis / Charts synchronized with the map / Drag a finger along a chart
	// spec: dashboard / Chart hover drives the tiles (cursor at the finger)
	expect(u.over.style.touchAction).toBe('pan-y');
	pointer(u.over, 'pointerdown', 40, 70);
	expect(setCursor.mock.lastCall).toEqual(at(30, 50));
	pointer(u.over, 'pointermove', 140, 70);
	expect(setCursor.mock.lastCall).toEqual(at(130, 50));
	pointer(u.over, 'pointermove', 900, 0); // the finger left the plot
	expect(setCursor.mock.lastCall).toEqual(at(300, 0));
});

test('scroll from a chart', () => {
	// spec: app-shell / Charts follow a finger / Scroll from a chart
	pointer(u.over, 'pointerdown', 40, 70);
	pointer(u.over, 'pointercancel');
	expect(setCursor.mock.lastCall).toEqual(cleared);
});

test('read after lifting', () => {
	// spec: app-shell / Charts follow a finger / Read after lifting
	pointer(u.over, 'pointerdown', 40, 70);
	pointer(u.over, 'pointerup', 40, 70);
	pointer(u.root, 'pointerdown', 40, 70); // the chart's own axis or legend is not outside
	expect(setCursor).toHaveBeenCalledTimes(1);
	pointer(document.body, 'pointerdown');
	expect(setCursor.mock.lastCall).toEqual(cleared);
	pointer(document.body, 'pointerdown');
	expect(setCursor).toHaveBeenCalledTimes(2);
});

test('a mouse is left to uPlot, and a destroyed plot stops listening', () => {
	pointer(u.over, 'pointerdown', 40, 70, 'mouse');
	pointer(u.over, 'pointermove', 50, 70, 'mouse');
	pointer(document.body, 'pointerdown', 0, 0, 'mouse');
	expect(setCursor).not.toHaveBeenCalled();
	hooks.destroy(u);
	pointer(u.over, 'pointerdown', 40, 70);
	expect(setCursor).not.toHaveBeenCalled();
});

test('a chart with a picked point is marked, so its legend shows the values', () => {
	// spec: health / Metric cards (idle legends show names only)
	u.cursor.idx = 3;
	hooks.setCursor(u);
	expect(u.root.classList.contains('u-picked')).toBe(true);
	u.cursor.idx = null;
	hooks.setCursor(u);
	expect(u.root.classList.contains('u-picked')).toBe(false);
});

test('every uPlot chart follows a finger', () => {
	// spec: app-shell / Charts follow a finger / Drag along a chart
	const charts = readdirSync('src', { recursive: true, encoding: 'utf8' })
		.filter((f) => f.endsWith('.svelte'))
		.map((f) => readFileSync(`src/${f}`, 'utf8'))
		.filter((s) => s.includes('new uPlot('));
	expect(charts).toHaveLength(7);
	for (const s of charts) expect(s).toContain('plugins: [touch()]');
});
