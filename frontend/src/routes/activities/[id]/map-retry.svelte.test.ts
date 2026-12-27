import { expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

// Own file: the map module fails once, then loads, which other tests must not see.
const params = $state({ id: 'a1' });
vi.mock('$app/state', () => ({
	page: {
		get params() {
			return params;
		}
	}
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(() => Promise.resolve()) }));
const imports = vi.hoisted(() => ({ map: 0 }));
vi.mock('#lib/ActivityMap.svelte', async () => {
	if (!imports.map++) throw new Error('map module failed to load');
	return { default: (await import('./MapStub.test.svelte')).default };
});
vi.mock('#lib/MetricChart.svelte', async () => ({
	default: (await import('./MetricStub.test.svelte')).default
}));
vi.mock('#lib/ActivityChart.svelte', async () => ({
	default: (await import('./ChartsStub.test.svelte')).default
}));

import Page from './+page.svelte';

const activity = (id: string) => ({
	id,
	name: `Run ${id}`,
	start_time: '2026-12-20T07:00:00Z',
	utc_offset_s: 3600,
	sport_key: 'run',
	mapped_sport_key: 'run',
	has_streams: true,
	detail_status: 'done',
	device: { name: null, kind: null },
	zones: {},
	segments: { device: null, detected: [] },
	plan_match: null,
	plan: null,
	feedback: { rpe: null, rpe_origin: null, feel: null, feel_origin: null, comment: null },
	load: 0,
	load_method: 'none'
});
const STREAMS = { sample_count: 2, channels: { time: [0, 1], lat: [52, 52.1], lng: [21, 21.1] } };

test('after a failed map module the next activity waits for its map again', async () => {
	// spec: activity-log / Detail shown with its map / Detail waits for the map
	// a map that never reports ready
	(globalThis as { __mapGate?: Promise<void> }).__mapGate = new Promise(() => {});
	const bodies: Record<string, unknown> = {
		'/api/sports': [{ key: 'run', name: 'Run', family: 'run', has_gps: true, indoor: false }],
		'/api/activities/a1': activity('a1'),
		'/api/activities/a1/streams': STREAMS,
		'/api/activities/a2': activity('a2'),
		'/api/activities/a2/streams': STREAMS
	};
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string) => Promise.resolve({ ok: true, json: () => Promise.resolve(bodies[url]) }))
	);
	const m = mount(Page, { target: document.body });
	const shown = () => document.querySelector('.content:not(.hold) h1')?.textContent;
	await vi.waitFor(() => expect(shown()).toBe('Run a1'));

	params.id = 'a2';
	flushSync();
	await vi.waitFor(() => expect(document.querySelector('[data-testid="map"]')).not.toBeNull());
	expect(shown()).toBeUndefined();

	await unmount(m);
	vi.unstubAllGlobals();
	delete (globalThis as { __mapGate?: Promise<void> }).__mapGate;
});
