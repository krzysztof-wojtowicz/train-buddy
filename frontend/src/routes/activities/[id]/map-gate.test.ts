import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { mount, unmount } from 'svelte';

const params = vi.hoisted(() => ({ id: 'a1' }));
vi.mock('$app/state', () => ({ page: { params } }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(() => Promise.resolve()) }));
vi.mock('#lib/ActivityMap.svelte', async () => ({
	default: (await import('./MapStub.test.svelte')).default
}));
vi.mock('#lib/MetricChart.svelte', async () => ({
	default: (await import('./MetricStub.test.svelte')).default
}));
vi.mock('#lib/ActivityChart.svelte', async () => ({
	default: (await import('./ChartsStub.test.svelte')).default
}));

import Page from './+page.svelte';

const ACTIVITY = {
	id: 'a1',
	name: 'Morning run',
	start_time: '2026-12-20T07:00:00Z',
	utc_offset_s: 3600,
	external_type: 'Run',
	sport_key: 'run',
	mapped_sport_key: 'run',
	sport_overridden: false,
	distance_m: 10000,
	moving_time_s: 3000,
	elapsed_time_s: 3100,
	elevation_gain_m: 50,
	avg_hr: 150,
	max_hr: 170,
	avg_power_w: null,
	avg_gap_speed: null,
	detail_status: 'done',
	has_streams: true,
	device: { name: 'Forerunner 965', kind: 'watch' },
	zones: {},
	segments: { device: null, detected: [] },
	plan_match: null,
	plan: null,
	feedback: { rpe: null, rpe_origin: null, feel: null, feel_origin: null, comment: null },
	load: 0,
	load_method: 'none'
};
const STREAMS = {
	sample_count: 2,
	channels: { time: [0, 1], heartrate: [140, 141], lat: [52, 52.1], lng: [21, 21.1] }
};
const SPORTS = [{ key: 'run', name: 'Run', family: 'run', has_gps: true, indoor: false }];

let mounted: object[] = [];
let sports = SPORTS;
let streams: unknown = STREAMS;
let release!: () => void;
beforeEach(() => {
	(globalThis as { __mapGate?: Promise<void> }).__mapGate = new Promise((r) => (release = r));
	sports = SPORTS;
	streams = STREAMS;
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => {
			const body =
				url === '/api/sports'
					? sports
					: url === '/api/activities/a1'
						? ACTIVITY
						: url === '/api/activities/a1/streams'
							? streams
							: undefined;
			if (body === undefined) throw new Error(`unexpected ${url}`);
			return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
		})
	);
});
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
	vi.useRealTimers();
	delete (globalThis as { __mapGate?: Promise<void> }).__mapGate;
});

const open = async () => {
	mounted.push(mount(Page, { target: document.body }));
	await vi.waitFor(() => expect(document.querySelector('[data-testid="map"]')).not.toBeNull());
};
const held = () => document.querySelector('.hold') !== null;
const placeholders = () => document.querySelectorAll('.skeleton').length;

test('a GPS run keeps its placeholders until the map is ready', async () => {
	// spec: activity-log / Detail shown with its map / Detail waits for the map
	// spec: app-shell / Skeleton placeholders / Activity detail loading
	await open();
	expect(held()).toBe(true);
	expect(placeholders()).toBeGreaterThan(6);
	expect(document.querySelector('.hold h1')).not.toBeNull(); // rendered underneath, so the map has a size
});

test('the header, summary and map appear in one update when the map is ready', async () => {
	// spec: activity-log / Detail shown with its map / Everything at once
	await open();
	release();
	await vi.waitFor(() => expect(held()).toBe(false));
	expect(document.querySelector('.skeleton .skeleton, [aria-busy="true"] header')).toBeNull();
	expect(document.querySelector('h1')!.textContent).toBe('Morning run');
	expect(document.querySelector('[data-testid="map"]')).not.toBeNull();
});

test('an indoor ride without a position is shown at once', async () => {
	// spec: activity-log / Detail shown with its map / No track, no wait
	sports = [{ key: 'run', name: 'Run', family: 'run', has_gps: false, indoor: true }];
	streams = { sample_count: 2, channels: { time: [0, 1], heartrate: [140, 141] } };
	mounted.push(mount(Page, { target: document.body }));
	await vi.waitFor(() => expect(document.querySelector('h1')).not.toBeNull());
	await vi.waitFor(() => expect(held()).toBe(false));
	expect(document.querySelector('[data-testid="map"]')).toBeNull();
});

test('streams without a position do not wait for a map either', async () => {
	// spec: activity-log / Detail shown with its map / No track, no wait
	streams = { sample_count: 2, channels: { time: [0, 1], heartrate: [140, 141] } };
	mounted.push(mount(Page, { target: document.body }));
	await vi.waitFor(() => expect(document.querySelector('h1')).not.toBeNull());
	await vi.waitFor(() => expect(held()).toBe(false));
});

test('a map that is not ready after 5 s no longer holds the detail', async () => {
	// spec: activity-log / Detail shown with its map / Map slow to load
	vi.useFakeTimers({ toFake: ['setTimeout'] });
	await open();
	expect(held()).toBe(true);
	await vi.advanceTimersByTimeAsync(4900);
	expect(held()).toBe(true);
	await vi.advanceTimersByTimeAsync(200);
	expect(held()).toBe(false);
	expect(document.querySelector('h1')).not.toBeNull();
});

test.each(['sports', 'streams'])(
	'a failed %s load does not keep the detail hidden',
	async (which) => {
		// spec: activity-log / Detail shown with its map (a failed load)
		// an undefined body makes the stubbed fetch throw
		if (which === 'sports') sports = undefined as never;
		else streams = undefined;
		mounted.push(mount(Page, { target: document.body }));
		await vi.waitFor(() => expect(document.body.textContent).toContain('Could not load'));
		expect(held()).toBe(false);
		expect(placeholders()).toBe(0);
	}
);

test('the 5 s for the map start when the streams arrive', async () => {
	// spec: activity-log / Detail shown with its map / Map slow to load
	vi.useFakeTimers({ toFake: ['setTimeout'] });
	let arrive!: () => void;
	streams = new Promise((r) => (arrive = () => r(STREAMS)));
	mounted.push(mount(Page, { target: document.body }));
	await vi.advanceTimersByTimeAsync(6000);
	expect(held()).toBe(true);
	arrive();
	await vi.advanceTimersByTimeAsync(4900);
	expect(held()).toBe(true);
	await vi.advanceTimersByTimeAsync(200);
	expect(held()).toBe(false);
});
