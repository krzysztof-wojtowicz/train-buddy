import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { mount, unmount } from 'svelte';

// Own file: the mocked map module is evaluated once per file, so its gate cannot leak into other tests.
const params = vi.hoisted(() => ({ id: 'a1' }));
const gate = vi.hoisted(() => {
	let open!: () => void;
	const opened = new Promise<void>((r) => (open = r));
	return { opened, open };
});
vi.mock('$app/state', () => ({ page: { params } }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(() => Promise.resolve()) }));
vi.mock('#lib/ActivityMap.svelte', async () => {
	await gate.opened;
	return { default: (await import('./MapStub.test.svelte')).default };
});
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
let activity: Promise<unknown>;
beforeEach(() => {
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => {
			const body =
				url === '/api/sports'
					? SPORTS
					: url === '/api/activities/a1'
						? activity
						: url === '/api/activities/a1/streams'
							? STREAMS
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
});

test('the initial skeleton and the pending map module keep the placeholder in the map slot', async () => {
	// spec: app-shell / Content replaces its placeholder / Content arrives in place
	let release!: () => void;
	activity = new Promise((r) => (release = () => r(ACTIVITY)));
	mounted.push(mount(Page, { target: document.body }));
	await vi.waitFor(() => expect(document.querySelector('.cols .right .skeleton')).not.toBeNull());
	release();
	// streams resolved with a position channel, the map module still pending: the page stays held
	await vi.waitFor(() => expect(document.body.textContent).toContain('Distance'));
	await vi.waitFor(() => expect(document.querySelector('[data-testid="charts"]')).not.toBeNull());
	expect(document.querySelector('[data-testid="map"]')).toBeNull();
	expect(document.querySelector('.cols .right .skeleton')).not.toBeNull();
	expect(document.querySelector('.hold')).not.toBeNull();
	gate.open();
	await vi.waitFor(() =>
		expect(document.querySelector('.cols .right [data-testid="map"]')).not.toBeNull()
	);
	await vi.waitFor(() => expect(document.querySelector('.cols .right .skeleton')).toBeNull());
});
