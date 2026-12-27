import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import type uPlot from 'uplot';

// The real uPlot: which day is under the cursor during a zoom is its behaviour, not ours.
const plots = vi.hoisted(() => {
	// uPlot reads matchMedia when imported
	window.matchMedia = (() => ({
		matches: false,
		addEventListener() {},
		removeEventListener() {}
	})) as unknown as typeof window.matchMedia;
	return [] as unknown[];
});
vi.mock('uplot', async (original) => {
	const Real = (await original<{ default: new (...a: unknown[]) => object }>()).default;
	function Spy(...a: unknown[]) {
		const u = new Real(...a);
		plots.push(u);
		return u;
	}
	return { default: Object.assign(Spy, Real) };
});

import FormWidget from '#lib/FormWidget.svelte';

let m: object | undefined;
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
	const ctx = new Proxy<Record<string | symbol, unknown>>(
		{ measureText: () => ({ width: 10 }) },
		{ get: (t, k) => (k in t ? t[k] : () => {}), set: () => true }
	);
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
	vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
	vi.stubGlobal('Path2D', function () {
		return ctx;
	});
});
afterEach(() => {
	if (m) void unmount(m);
	document.body.innerHTML = '';
	plots.length = 0;
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

// n days ending 27 December 2026
const past = (n: number) =>
	Array.from({ length: n }, (_, i) => ({
		date: new Date(Date.UTC(2026, 11, 28 - n + i)).toISOString().slice(0, 10),
		load: 0,
		ctl: 40,
		atl: 30,
		tsb: 10,
		moving_time_s: 0,
		hrv: null,
		resting_hr: null,
		sleep_s: null
	}));

const shown = () => document.querySelector('.readout span')!.textContent;
// the day under the cursor line, formatted like the readout
const underCursor = (u: uPlot) =>
	new Date(u.data[0][u.cursor.idx!] * 1000)
		.toLocaleDateString('en-GB', {
			timeZone: 'UTC',
			weekday: 'short',
			day: 'numeric',
			month: 'short'
		})
		.replace(',', '');
const settle = async () => {
	await Promise.resolve(); // uPlot commits in a microtask
	flushSync();
};

test.each([
	['longer', 42, 365],
	['shorter', 365, 42]
])('the readout names the hovered day while zooming to a %s range', async (_n, from, to) => {
	// spec: dashboard / Chart hover drives the tiles (edge: range change under the pointer)
	const p = $state({ days: past(from), projection: [], ready: true });
	m = mount(FormWidget, { target: document.body, props: p });
	flushSync();
	await settle();
	const u = plots.at(-1) as uPlot;
	u.setCursor({ left: 200, top: 10 });
	await settle();
	expect(shown()).toBe(underCursor(u));

	p.days = past(to);
	flushSync();
	// a day the new range no longer holds shows today until the plot has the new data
	const first = Date.parse(`${p.days[0].date}T12:00:00Z`) / 1000;
	for (let frame = 0; frame < 30; frame++) {
		vi.advanceTimersToNextFrame();
		await settle();
		const gone = u.data[0][u.cursor.idx!] < first;
		expect(shown(), `frame ${frame}`).toBe(gone ? 'Sun 27 Dec' : underCursor(u));
	}
});
