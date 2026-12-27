import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { readFileSync } from 'node:fs';

type Options = { attributionControl?: unknown };
const gl = vi.hoisted(() => ({
	options: [] as Options[],
	paint: [] as [string, unknown[]][], // every line-gradient set, per layer
	layers: [] as { id: string; paint: Record<string, unknown> }[],
	sources: [] as [string, Record<string, unknown>][],
	moves: [] as ((e: { originalEvent?: Event }) => void)[]
}));
vi.mock('maplibre-gl', () => ({
	setWorkerUrl: () => {},
	Map: class {
		constructor(o: Options) {
			gl.options.push(o);
		}
		on(event: string, fn: () => void) {
			if (event === 'movestart') gl.moves.push(fn);
			if (event === 'load') queueMicrotask(fn);
		}
		addSource(id: string, source: Record<string, unknown>) {
			gl.sources.push([id, source]);
		}
		addLayer(l: { id: string; paint: Record<string, unknown> }) {
			gl.layers.push(l);
		}
		setPaintProperty(layer: string, key: string, value: unknown[]) {
			if (key === 'line-gradient') gl.paint.push([layer, value]);
		}
		getSource() {
			return undefined;
		}
		remove() {}
	}
}));

import ActivityMap from './ActivityMap.svelte';

const coords: [number, number][] = [
	[21, 52],
	[21, 52.01],
	[21, 52.02]
];
const TOKENS = {
	'--sport-run': '#7fa8e0',
	'--zone-3': '#00ff00',
	'--zone-4': '#ffff00',
	'--zone-6': '#ff0000'
};

let mounted: object[] = [];
let frames: FrameRequestCallback[] = [];
let reduce = false;
beforeEach(() => {
	for (const [k, v] of Object.entries(TOKENS)) document.documentElement.style.setProperty(k, v);
	vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
	vi.stubGlobal('cancelAnimationFrame', () => {});
	vi.stubGlobal('matchMedia', () => ({ matches: reduce }));
});
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	frames = [];
	reduce = false;
	for (const list of Object.values(gl)) list.length = 0;
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

const render = async (props: Record<string, unknown> = {}) => {
	const m = mount(ActivityMap, {
		target: document.body,
		props: {
			coords,
			bounds: [coords[0], coords[2]],
			marker: null,
			family: 'run',
			speed: [2.5, 3, 3.5],
			heartrate: [120, 140, 160],
			shown: true,
			...props
		}
	});
	mounted.push(m);
	await vi.waitFor(() => expect(gl.paint.length).toBeGreaterThan(0));
	return m;
};
// the next animation frame at time t (ms)
const frame = (t: number) => {
	frames.splice(0).forEach((f) => f(t));
	flushSync();
};
const gradient = () => gl.paint.at(-1)![1];
const colors = () =>
	gradient()
		.slice(3)
		.filter((x) => typeof x === 'string');
const text = () => document.body.textContent.replaceAll('\u00a0', ' ').replace(/\s+/g, ' ');
const offered = async () => {
	document.querySelector<HTMLButtonElement>('[aria-label="Track color"]')!.click();
	await vi.waitFor(() => expect(document.querySelector('[role=option]')).not.toBeNull());
	return [...document.querySelectorAll<HTMLElement>('[role=option]')];
};
const pick = async (label: string) => {
	(await offered()).find((o) => o.textContent.trim() === label)!.click();
	flushSync();
};
const drawAll = () => {
	frame(0);
	frame(1200);
};

test('the track is one line in the sport color', async () => {
	// spec: activity-log / Map of the track / Track in sport color
	await render();
	drawAll();
	expect(gl.sources[0][1].lineMetrics).toBe(true);
	expect(gl.layers[0].paint['line-width']).toBe(4);
	expect(colors()).toEqual(['#7fa8e0', '#7fa8e0']);
});

test('pace colors the slowest parts green and the fastest red, with both paces', async () => {
	// spec: activity-log / Track coloring / Color by pace
	await render();
	drawAll();
	await pick('Pace');
	expect(colors()[0]).toBe('#00ff00');
	expect(colors().at(-1)).toBe('#ff0000');
	expect(text()).toContain('6:40 min/km');
	expect(text()).toContain('4:46 min/km');
});

test('a ride offers speed', async () => {
	// spec: activity-log / Track coloring / Color by pace
	await render({ family: 'ride' });
	expect((await offered()).map((o) => o.textContent.trim())).toEqual([
		'Default',
		'Speed',
		'Heart rate'
	]);
});

test('heart rate colors the highest parts red', async () => {
	// spec: activity-log / Track coloring / Color by heart rate
	await render();
	drawAll();
	await pick('Heart rate');
	expect(colors()[0]).toBe('#00ff00');
	expect(colors().at(-1)).toBe('#ff0000');
	expect(text()).toContain('120 bpm');
	expect(text()).toContain('160 bpm');
});

test('heart rate is not offered without a recording of it', async () => {
	// spec: activity-log / Track coloring / No heart rate
	await render({ heartrate: [null, null, null] });
	expect((await offered()).map((o) => o.textContent.trim())).toEqual(['Default', 'Pace']);
});

test('a map with nothing to color by has no picker', async () => {
	// spec: activity-log / Track coloring / No heart rate
	await render({ speed: [0, 0.2, null], heartrate: [] });
	expect(document.querySelector('[aria-label="Track color"]')).toBeNull();
});

test('another activity starts with the default color', async () => {
	// spec: activity-log / Track coloring / Next activity
	const first = await render();
	await pick('Heart rate');
	void unmount(first);
	mounted = [];
	document.body.innerHTML = '';
	gl.paint.length = 0;
	await render();
	expect(document.querySelector('[aria-label="Track color"]')!.textContent.trim()).toBe('Default');
});

test('the track grows from its start to its finish in 1.2 s', async () => {
	// spec: activity-log / Track draws itself / Open an activity
	await render();
	expect(colors()).toEqual(['transparent']);
	frame(100);
	frame(700);
	expect(gradient()).toContain(0.5);
	expect(colors().at(-1)).toBe('transparent');
	frame(1300);
	expect(colors()).not.toContain('transparent');
	expect(frames).toHaveLength(0);
});

test('the track is not drawn while the page is still held', async () => {
	// spec: activity-log / Track draws itself / Open an activity
	await render({ shown: false });
	expect(frames).toHaveLength(0);
	expect(colors()).toEqual(['transparent']);
});

test('picking another color does not draw the track again', async () => {
	// spec: activity-log / Track draws itself / Change the color
	await render();
	drawAll();
	await pick('Heart rate');
	expect(colors()).not.toContain('transparent');
	expect(frames).toHaveLength(0);
});

test('reduced motion shows the whole track at once', async () => {
	// spec: activity-log / Track draws itself / Reduced motion
	reduce = true;
	await render();
	await vi.waitFor(() => expect(colors()).toEqual(['#7fa8e0', '#7fa8e0']));
	expect(frames).toHaveLength(0);
});

const credit = () => document.querySelector('.credit')!;
const info = () => credit().querySelector<HTMLButtonElement>('[aria-label="Map credits"]');

test('credit shown: tiny muted text with links, without the MapLibre control', async () => {
	// spec: activity-log / Quiet map credit / Credit shown
	await render();
	expect(gl.options[0].attributionControl).toBe(false);
	expect(credit().textContent.replace(/\s+/g, ' ').trim()).toBe('© OpenMapTiles © OpenStreetMap');
	expect([...credit().querySelectorAll('a')].map((a) => a.href)).toEqual([
		'https://www.openmaptiles.org/',
		'https://www.openstreetmap.org/copyright'
	]);
	expect(info()).toBeNull();
	const css = readFileSync('src/lib/ActivityMap.svelte', 'utf8');
	const rule = css.match(/\.credit p {[^}]*}/)![0];
	expect(rule).toContain('color: var(--muted);');
	expect(rule).toContain('font-size: var(--text-2xs);');
	expect(rule).not.toMatch(/shadow|background/);
});

test('credit collapses after 5 seconds to an "i" button that shows it again', async () => {
	// spec: activity-log / Quiet map credit / Credit collapses
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	await render();
	vi.advanceTimersByTime(4000); // vi.waitFor in render() already moved the clock a little
	flushSync();
	expect(info()).toBeNull();
	vi.advanceTimersByTime(1000);
	flushSync();
	expect(credit().querySelectorAll('a')).toHaveLength(0);
	info()!.click();
	flushSync();
	expect(credit().querySelectorAll('a')).toHaveLength(2);
	expect(info()!.getAttribute('aria-expanded')).toBe('true');
});

test('the focus stays in the credit when it collapses, and "i" comes before the links', async () => {
	// spec: activity-log / Quiet map credit / Credit collapses
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	await render();
	credit().querySelector('a')!.focus();
	await vi.advanceTimersByTimeAsync(5000);
	flushSync();
	expect(document.activeElement).toBe(info());
	info()!.click();
	flushSync();
	// tab order: the button, then the links it opens; row-reverse keeps the button in the corner
	expect(credit().firstElementChild).toBe(info());
	const css = readFileSync('src/lib/ActivityMap.svelte', 'utf8');
	expect(css).toMatch(/\.credit {[^}]*flex-direction: row-reverse;/);
});

test('credit collapses at once when the user moves the map', async () => {
	// spec: activity-log / Quiet map credit / Credit collapses
	await render();
	gl.moves.forEach((f) => f({})); // the map moving itself (fitting, resizing) does not count
	flushSync();
	expect(info()).toBeNull();
	gl.moves.forEach((f) => f({ originalEvent: new Event('pointerdown') }));
	flushSync();
	expect(info()).not.toBeNull();
	expect(credit().querySelectorAll('a')).toHaveLength(0);
});

test('a held page does not count, and a move or a second press closes the reopened credit', async () => {
	// spec: activity-log / Quiet map credit / Credit collapses
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	await render({ shown: false });
	vi.advanceTimersByTime(60_000);
	flushSync();
	expect(info()).toBeNull();
	const move = () => gl.moves.forEach((f) => f({ originalEvent: new KeyboardEvent('keydown') }));
	const links = () => credit().querySelectorAll('a').length;
	move();
	flushSync();
	for (const close of [move, () => info()!.click()]) {
		info()!.click();
		flushSync();
		expect(links()).toBe(2);
		close();
		flushSync();
		expect(links()).toBe(0);
		expect(info()!.getAttribute('aria-expanded')).toBe('false');
	}
});
