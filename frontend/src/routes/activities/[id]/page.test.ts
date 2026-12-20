import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { mount, unmount } from 'svelte';

const params = vi.hoisted(() => ({ id: 'a1' }));
vi.mock('$app/state', () => ({ page: { params } }));
vi.mock('#lib/ActivityMap.svelte', async () => ({
	default: (await import('./MapStub.test.svelte')).default
}));
vi.mock('#lib/StreamCharts.svelte', async () => ({
	default: (await import('./ChartsStub.test.svelte')).default
}));

import Page from './+page.svelte';

const SPORTS = [
	{ key: 'run', name: 'Run', family: 'run', has_gps: true, indoor: false },
	{ key: 'orienteering', name: 'Orienteering', family: 'run', has_gps: true, indoor: false },
	{ key: 'indoor_ride', name: 'Indoor ride', family: 'ride', has_gps: false, indoor: true }
];

const detail = (over: Record<string, unknown> = {}) => ({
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
	detail_status: 'done',
	has_streams: false,
	feedback: {
		rpe: null,
		rpe_origin: null,
		feel: null,
		feel_origin: null,
		comment: null,
		has_feedback: false
	},
	load: 0,
	load_method: 'none',
	...over
});

const STREAMS = {
	sample_count: 2,
	channels: {
		time: [0, 1],
		heartrate: [140, 141],
		watts: [200, 210],
		lat: [52, 52.1],
		lng: [21, 21.1]
	}
};

type Route = (init?: RequestInit) => unknown;
let routes: Record<string, Route> = {};
const fetchMock = vi.fn((url: string, init?: RequestInit) => {
	const r = routes[`${init?.method ?? 'GET'} ${url}`];
	if (!r) throw new Error(`unexpected ${init?.method ?? 'GET'} ${url}`);
	return Promise.resolve({ ok: true, json: () => Promise.resolve(r(init)) });
});

let mounted: object[] = [];
beforeEach(() => {
	routes = { 'GET /api/sports': () => SPORTS };
	vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
	fetchMock.mockClear();
});

const render = () => mounted.push(mount(Page, { target: document.body }));
const text = () => (document.body.textContent ?? '').replaceAll('\u00a0', ' ');
const byText = (sel: string, t: string) =>
	[...document.querySelectorAll<HTMLElement>(sel)].find((e) => e.textContent?.trim() === t)!;
const bodyOf = (method: string, url: string) =>
	JSON.parse(
		(fetchMock.mock.calls.find((c) => c[0] === url && c[1]?.method === method)![1] as RequestInit)
			.body as string
	) as unknown;

test('open detail shows the summary', async () => {
	// spec: activity-log / Activity detail screen / Open detail
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await vi.waitFor(() => expect(text()).toContain('Morning run'));
	expect(text()).toContain('20 Dec 2026');
	expect(text()).toContain('08:00');
	expect(text()).toContain('10.0 km');
	expect(text()).toContain('50 min');
	expect(text()).toContain('150 bpm');
});

test('pace for running sports', async () => {
	// spec: activity-log / Activity detail screen / Pace for running sports
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await vi.waitFor(() => expect(text()).toContain('5:00 min/km'));
	expect(text()).not.toContain('km/h');
});

test('speed for other sports', async () => {
	// spec: activity-log / Activity detail screen / Pace for running sports (edge: speed otherwise)
	routes['GET /api/activities/a1'] = () =>
		detail({ sport_key: 'indoor_ride', mapped_sport_key: 'indoor_ride' });
	render();
	await vi.waitFor(() => expect(text()).toContain('12.0 km/h'));
});

test('change sport on screen', async () => {
	// spec: activity-log / Change the sport of one activity / Change sport on screen
	routes['GET /api/activities/a1'] = () => detail();
	routes['PUT /api/activities/a1/sport'] = (init) => {
		const key = (JSON.parse(init!.body as string) as { sport_key: string | null }).sport_key;
		return detail({ sport_key: key ?? 'run', sport_overridden: key !== null });
	};
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('option')).toHaveLength(3));
	const select = document.querySelector('select')!;
	select.value = 'orienteering';
	select.dispatchEvent(new Event('change', { bubbles: true }));
	await vi.waitFor(() => expect(text()).toContain('Set manually'));
	expect(bodyOf('PUT', '/api/activities/a1/sport')).toEqual({ sport_key: 'orienteering' });
	expect(select.value).toBe('orienteering');
	byText('button', 'Reset to Run').click();
	await vi.waitFor(() => expect(text()).not.toContain('Set manually'));
	expect(select.value).toBe('run');
});

test.each([
	['pending', 'The recording is not downloaded yet.'],
	['none', 'No recording for this activity.']
])('details not downloaded yet (%s)', async (status, note) => {
	// spec: activity-log / Stream charts synchronized with the map / Details not downloaded yet
	routes['GET /api/activities/a1'] = () => detail({ detail_status: status });
	render();
	await vi.waitFor(() => expect(text()).toContain(note));
	expect(document.querySelector('[data-testid="map"]')).toBeNull();
	expect(document.querySelector('[data-testid="charts"]')).toBeNull();
	expect(fetchMock.mock.calls.some((c) => String(c[0]).endsWith('/streams'))).toBe(false);
});

test('prefilled from the source', async () => {
	// spec: activity-feedback / Feedback form on the detail screen / Prefilled from the source
	routes['GET /api/activities/a1'] = () =>
		detail({ feedback: { ...detail().feedback, rpe: 6, rpe_origin: 'source' } });
	render();
	await vi.waitFor(() => expect(text()).toContain('from intervals.icu'));
	expect(byText('fieldset:first-of-type button', '6').getAttribute('aria-pressed')).toBe('true');
});

test('save on screen', async () => {
	// spec: activity-feedback / Feedback form on the detail screen / Save on screen
	routes['GET /api/activities/a1'] = () =>
		detail({ feedback: { ...detail().feedback, rpe: 6, rpe_origin: 'source' } });
	routes['PUT /api/activities/a1/feedback'] = () =>
		detail({
			feedback: {
				rpe: 7,
				rpe_origin: 'user',
				feel: 4,
				feel_origin: 'user',
				comment: 'Legs heavy',
				has_feedback: true
			}
		});
	render();
	await vi.waitFor(() => expect(text()).toContain('Feedback'));
	const [rpeSet, feelSet] = document.querySelectorAll('fieldset');
	[...rpeSet.querySelectorAll('button')].find((b) => b.textContent === '7')!.click();
	[...feelSet.querySelectorAll('button')].find((b) => b.textContent === '4')!.click();
	const ta = document.querySelector('textarea')!;
	ta.value = 'Legs heavy';
	ta.dispatchEvent(new Event('input', { bubbles: true }));
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(text()).toContain('Saved'));
	expect(bodyOf('PUT', '/api/activities/a1/feedback')).toEqual({
		rpe: 7,
		feel: 4,
		comment: 'Legs heavy'
	});
	expect(text()).not.toContain('from intervals.icu');
	expect(text()).toContain('Good');
});

test('activity with GPS shows map and charts, hover moves the marker', async () => {
	// spec: activity-log / Map of the track / Activity with GPS
	routes['GET /api/activities/a1'] = () => detail({ has_streams: true });
	routes['GET /api/activities/a1/streams'] = () => STREAMS;
	render();
	await vi.waitFor(() => expect(document.querySelector('[data-testid="map"]')).not.toBeNull());
	const map = document.querySelector<HTMLElement>('[data-testid="map"]')!;
	expect(JSON.parse(map.dataset.coords!)).toEqual([
		[21, 52],
		[21.1, 52.1]
	]);
	expect(map.dataset.marker).toBe('null');
	await vi.waitFor(() => expect(document.querySelector('[data-testid="charts"]')).not.toBeNull());
	expect(text()).toContain('Heart rate,Power');
	document.querySelector<HTMLButtonElement>('[data-testid="hover"]')!.click();
	// spec: activity-log / Stream charts synchronized with the map / Hover synchronizes map (wiring)
	await vi.waitFor(() => expect(map.dataset.marker).toBe('[21,52]'));
});

test('activity without GPS shows charts but no map', async () => {
	// spec: activity-log / Map of the track / Activity without GPS
	routes['GET /api/activities/a1'] = () =>
		detail({ has_streams: true, sport_key: 'indoor_ride', mapped_sport_key: 'indoor_ride' });
	routes['GET /api/activities/a1/streams'] = () => ({
		sample_count: 2,
		channels: { time: [0, 1], watts: [200, 210] }
	});
	render();
	await vi.waitFor(() => expect(document.querySelector('[data-testid="charts"]')).not.toBeNull());
	expect(document.querySelector('[data-testid="map"]')).toBeNull();
	expect(text()).toContain('12.0 km/h');
});

test('feedback changes the shown load', async () => {
	// spec: activity-log / Training load on the activity screens / Feedback changes the shown load
	routes['GET /api/activities/a1'] = () => detail();
	routes['PUT /api/activities/a1/feedback'] = () => detail({ load: 90, load_method: 'rpe' });
	render();
	await vi.waitFor(() => expect(text()).toContain('Feedback'));
	expect(text()).not.toContain('Load');
	[...document.querySelectorAll('fieldset')[0].querySelectorAll('button')]
		.find((b) => b.textContent === '9')!
		.click();
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(text()).toContain('Load 90 RPE'));
});

test('no load shown on the detail screen', async () => {
	// spec: activity-log / Training load on the activity screens / No load shown
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await vi.waitFor(() => expect(text()).toContain('Feedback'));
	expect(text()).not.toContain('Load');
});

test('picking the selected RPE again clears it, Save is primary, Saved is a status', async () => {
	// spec: app-shell / Shared single-choice toggle / Clear a selection
	routes['GET /api/activities/a1'] = () =>
		detail({ feedback: { ...detail().feedback, rpe: 6, rpe_origin: 'source' } });
	routes['PUT /api/activities/a1/feedback'] = () => detail();
	render();
	await vi.waitFor(() => expect(text()).toContain('Feedback'));
	const six = byText('fieldset:first-of-type button', '6');
	six.click();
	await Promise.resolve();
	expect(six.getAttribute('aria-pressed')).toBe('false');
	// spec: app-shell / Shared buttons / Same look on every screen
	expect(byText('button', 'Save').dataset.variant).toBe('primary');
	// spec: app-shell / Status messages / Success message
	byText('button', 'Save').click();
	await vi.waitFor(() =>
		expect(document.querySelector('[role=status]')!.textContent).toBe('Saved')
	);
});

test('failed save is an alert', async () => {
	// spec: app-shell / Status messages / Error message
	routes['GET /api/activities/a1'] = () => detail();
	routes['PUT /api/activities/a1/feedback'] = () => {
		throw new Error('x');
	};
	render();
	await vi.waitFor(() => expect(text()).toContain('Feedback'));
	byText('button', 'Save').click();
	await vi.waitFor(() =>
		expect(document.querySelector('[role=alert]')!.textContent).toBe('Could not save')
	);
});
