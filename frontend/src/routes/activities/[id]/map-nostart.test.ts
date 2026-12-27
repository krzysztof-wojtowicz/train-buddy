import { afterEach, expect, test, vi } from 'vitest';
import { mount, unmount } from 'svelte';

const params = vi.hoisted(() => ({ id: 'a1' }));
vi.mock('$app/state', () => ({ page: { params } }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(() => Promise.resolve()) }));
vi.mock('maplibre-gl', () => ({
	setWorkerUrl: () => {},
	Map: class {
		constructor() {
			throw new Error('Failed to initialize WebGL');
		}
	}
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

let m: object;
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
});

test('a map the browser cannot start leaves the rest of the detail', async () => {
	// spec: activity-log / Detail shown with its map / Map cannot start
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => {
			const body =
				url === '/api/sports' ? SPORTS : url === '/api/activities/a1' ? ACTIVITY : STREAMS;
			return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
		})
	);
	m = mount(Page, { target: document.body });
	await vi.waitFor(() => expect(document.querySelector('.content:not(.hold)')).not.toBeNull());
	expect(document.querySelector('h1')!.textContent).toBe('Morning run');
	expect(document.querySelector('[data-testid="charts"]')).not.toBeNull();
	expect(document.querySelector('.content .right')).toBeNull();
	expect(document.querySelector('.content .cols.nomap')).not.toBeNull();
});
