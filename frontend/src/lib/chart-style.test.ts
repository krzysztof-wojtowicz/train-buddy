import { expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import uPlot from 'uplot';
import { isolated } from './chart-scales';
import { axis, cursor, line } from './chart-style';

vi.stubGlobal('document', { documentElement: {} });
vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => ' x ' }));

test('spec: Idle chart - smoothed lines, no grid, no point markers', () => {
	const l = line('#f00');
	expect(l.paths).toBeTypeOf('function');
	expect(l.points?.show).toBe(false);
	expect(l.stroke).toBe('#f00');
	const a = axis();
	expect(a.grid?.show).toBe(false);
	expect(a.ticks?.show).toBe(false);
});

test('spec: Hover - vertical line and filled dots only, no horizontal line', () => {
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

test('spec: Isolated value - a series can re-enable points with an isolated filter', () => {
	const filter = () => [1];
	const l = line('#f00', { points: { show: true, filter } });
	expect(l.points?.show).toBe(true);
	expect(l.points?.filter).toBe(filter);
	expect(isolated([null, 5, null])).toEqual([1]);
});

test('spec: Hover - tokens.css styles the vertical cursor line', () => {
	const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
	expect(css).toMatch(/\.u-cursor-x\s*{[^}]*border-right-style:\s*solid/);
});
