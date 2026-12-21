import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { mount, unmount } from 'svelte';

const params = vi.hoisted(() => ({ id: 'a1' }));
const nav = vi.hoisted(() => ({ goto: vi.fn(() => Promise.resolve()) }));
vi.mock('$app/state', () => ({ page: { params } }));
vi.mock('$app/navigation', () => nav);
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
	device: { name: 'Forerunner 965', kind: 'watch' },
	zones: {},
	laps: [],
	feedback: {
		rpe: null,
		rpe_origin: null,
		feel: null,
		feel_origin: null,
		comment: null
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
	nav.goto.mockClear();
});

const render = () => mounted.push(mount(Page, { target: document.body }));
const text = () => (document.body.textContent ?? '').replaceAll('\u00a0', ' ');
const edit = async () => {
	await vi.waitFor(() => expect(text()).toContain('Feedback'));
	byText('button', 'Edit').click();
	await vi.waitFor(() => expect(document.querySelector('textarea')).not.toBeNull());
};
const pickSport = async (name: string) => {
	document.querySelector<HTMLButtonElement>('.trigger')!.click();
	await vi.waitFor(() => expect(document.querySelector('[role=option]')).not.toBeNull());
	byText('[role=option]', name).click();
};
const withFeedback = (f: Record<string, unknown>) =>
	detail({ feedback: { ...detail().feedback, ...f } });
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

test('header of a run', async () => {
	// spec: activity-log / Activity detail screen / Header of a run
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await vi.waitFor(() => expect(text()).toContain('Morning run'));
	expect(document.querySelector<HTMLElement>('.marker')!.style.background).toBe('var(--sport-run)');
	expect(document.querySelector('header .icon svg')).not.toBeNull();
	expect(document.querySelector('[data-device-icon="watch"]')).not.toBeNull();
	expect(text()).toContain('Forerunner 965');
});

test('missing values omitted', async () => {
	// spec: activity-log / Activity detail screen / Missing values omitted
	routes['GET /api/activities/a1'] = () =>
		detail({ distance_m: null, elevation_gain_m: null, avg_hr: 100 });
	render();
	await vi.waitFor(() => expect(text()).toContain('Avg heart rate'));
	for (const w of ['Distance', 'Speed', 'Pace', 'Elevation']) expect(text()).not.toContain(w);
});

test('read-only by default', async () => {
	// spec: activity-log / Edit mode on the detail screen / Read-only by default
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await vi.waitFor(() => expect(text()).toContain('Feedback'));
	expect(document.querySelector('textarea, input, .trigger')).toBeNull();
	expect(text()).not.toContain('Delete');
	expect(byText('button', 'Edit')).toBeTruthy();
});

test('enter edit mode', async () => {
	// spec: activity-log / Edit mode on the detail screen / Enter edit mode
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await edit();
	expect(document.querySelector('.trigger')).not.toBeNull();
	expect(document.querySelectorAll('[aria-label="Feel"], .face')).toHaveLength(5);
	for (const t of ['Save', 'Cancel', 'Delete']) expect(byText('button', t)).toBeTruthy();
});

test('cancel discards input', async () => {
	// spec: activity-log / Edit mode on the detail screen / Cancel discards input
	routes['GET /api/activities/a1'] = () => withFeedback({ rpe: 6 });
	render();
	await edit();
	byText('fieldset:first-of-type button', '8').click();
	byText('button', 'Cancel').click();
	await vi.waitFor(() => expect(document.querySelector('textarea')).toBeNull());
	expect(text()).toContain('6/10');
	expect(fetchMock.mock.calls.some((c) => c[1]?.method === 'PUT')).toBe(false);
});

test('prefilled from the source', async () => {
	// spec: activity-feedback / Feedback form on the detail screen / Prefilled from the source
	routes['GET /api/activities/a1'] = () => withFeedback({ rpe: 6, rpe_origin: 'source' });
	render();
	await vi.waitFor(() => expect(text()).toContain('6/10'));
	expect(text()).toContain('from intervals.icu');
	byText('button', 'Edit').click();
	await vi.waitFor(() => expect(document.querySelector('textarea')).not.toBeNull());
	expect(byText('fieldset:first-of-type button', '6').getAttribute('aria-pressed')).toBe('true');
});

test('save on screen', async () => {
	// spec: activity-feedback / Feedback form on the detail screen / Save on screen
	routes['GET /api/activities/a1'] = () => withFeedback({ rpe: 6, rpe_origin: 'source' });
	routes['PUT /api/activities/a1/feedback'] = () =>
		withFeedback({
			rpe: 7,
			rpe_origin: 'user',
			feel: 4,
			feel_origin: 'user',
			comment: 'Legs heavy'
		});
	render();
	await edit();
	byText('fieldset:first-of-type button', '7').click();
	document.querySelector<HTMLButtonElement>('[aria-label="Good"]')!.click();
	const ta = document.querySelector('textarea')!;
	ta.value = 'Legs heavy';
	ta.dispatchEvent(new Event('input', { bubbles: true }));
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(document.querySelector('textarea')).toBeNull());
	expect(bodyOf('PUT', '/api/activities/a1/feedback')).toEqual({
		rpe: 7,
		feel: 4,
		comment: 'Legs heavy'
	});
	expect(fetchMock.mock.calls.some((c) => String(c[0]).endsWith('/sport'))).toBe(false);
	expect(text()).toContain('7/10');
	expect(text()).toContain('Legs heavy');
	expect(text()).not.toContain('from intervals.icu');
	expect(document.querySelector('[data-feel="4"]')).not.toBeNull();
});

test.each([1, 5])('feel face colors (%i)', async (feel) => {
	// spec: activity-feedback / Feedback form on the detail screen / Feel face colors
	routes['GET /api/activities/a1'] = () => withFeedback({ feel });
	render();
	await vi.waitFor(() => expect(document.querySelector(`[data-feel="${feel}"]`)).not.toBeNull());
	expect(document.querySelector<SVGElement>(`[data-feel="${feel}"]`)!.style.color).toBe(
		feel === 1 ? 'var(--danger)' : 'var(--success)'
	);
});

test('no comment', async () => {
	// spec: activity-feedback / Feedback form on the detail screen / No comment
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await vi.waitFor(() => expect(text()).toContain('Feedback'));
	expect(document.querySelector('.note, textarea')).toBeNull();
});

test('change sport on screen', async () => {
	// spec: activity-log / Change the sport of one activity / Change sport on screen
	routes['GET /api/activities/a1'] = () => detail();
	routes['PUT /api/activities/a1/sport'] = (init) => {
		const key = (JSON.parse(init!.body as string) as { sport_key: string | null }).sport_key;
		return detail({ sport_key: key ?? 'run', sport_overridden: key !== null });
	};
	render();
	await edit();
	await pickSport('Orienteering');
	await vi.waitFor(() => expect(text()).toContain('Set manually'));
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(document.querySelector('textarea')).toBeNull());
	expect(bodyOf('PUT', '/api/activities/a1/sport')).toEqual({ sport_key: 'orienteering' });
	expect(fetchMock.mock.calls.some((c) => String(c[0]).endsWith('/feedback'))).toBe(false);
	expect(text()).toContain('Set manually');
});

test('reset sport to the mapped one', async () => {
	// spec: activity-log / Change the sport of one activity (reset offered)
	routes['GET /api/activities/a1'] = () =>
		detail({ sport_key: 'orienteering', sport_overridden: true });
	routes['PUT /api/activities/a1/sport'] = () => detail();
	render();
	await edit();
	byText('button', 'Reset to Run').click();
	await vi.waitFor(() => expect(text()).not.toContain('Set manually'));
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(document.querySelector('textarea')).toBeNull());
	expect(bodyOf('PUT', '/api/activities/a1/sport')).toEqual({ sport_key: null });
});

test('feedback changes the shown load', async () => {
	// spec: activity-log / Training load on the activity screens / Feedback changes the shown load
	routes['GET /api/activities/a1'] = () => detail();
	routes['PUT /api/activities/a1/feedback'] = () =>
		detail({ load: 90, load_method: 'rpe', feedback: { ...detail().feedback, rpe: 9 } });
	render();
	await edit();
	expect(text()).not.toContain('Load');
	byText('fieldset:first-of-type button', '9').click();
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(text()).toContain('Load 90 RPE'));
});

test('failed save is an alert and keeps edit mode', async () => {
	// spec: app-shell / Status messages / Error message
	routes['GET /api/activities/a1'] = () => detail();
	routes['PUT /api/activities/a1/feedback'] = () => {
		throw new Error('x');
	};
	render();
	await edit();
	byText('fieldset:first-of-type button', '3').click();
	byText('button', 'Save').click();
	await vi.waitFor(() =>
		expect(document.querySelector('[role=alert]')!.textContent).toBe('Could not save')
	);
	expect(document.querySelector('textarea')).not.toBeNull();
});

test('delete after confirming', async () => {
	// spec: activity-log / Delete on the detail screen / Delete after confirming
	routes['GET /api/activities/a1'] = () => detail();
	routes['PUT /api/activities/a1/hidden'] = () => ({ hidden: true });
	render();
	await edit();
	byText('button', 'Delete').click();
	await vi.waitFor(() => expect(text()).toContain('Delete activity?'));
	byText('button', 'Confirm').click();
	await vi.waitFor(() => expect(nav.goto).toHaveBeenCalledWith('/activities'));
	expect(bodyOf('PUT', '/api/activities/a1/hidden')).toEqual({ hidden: true });
});

test('delete not confirmed', async () => {
	// spec: activity-log / Delete on the detail screen / Delete not confirmed
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await edit();
	byText('button', 'Delete').click();
	await vi.waitFor(() => expect(text()).toContain('Delete activity?'));
	byText('button', 'Keep').click();
	await vi.waitFor(() => expect(text()).not.toContain('Delete activity?'));
	expect(document.querySelector('textarea')).not.toBeNull();
	expect(nav.goto).not.toHaveBeenCalled();
	expect(fetchMock.mock.calls.some((c) => String(c[0]).endsWith('/hidden'))).toBe(false);
});

test('track in sport color', async () => {
	// spec: activity-log / Map of the track / Track in sport color
	routes['GET /api/activities/a1'] = () =>
		detail({ has_streams: true, sport_key: 'indoor_ride', mapped_sport_key: 'indoor_ride' });
	routes['GET /api/activities/a1/streams'] = () => STREAMS;
	render();
	await vi.waitFor(() => expect(document.querySelector('[data-testid="map"]')).not.toBeNull());
	expect(document.querySelector<HTMLElement>('[data-testid="map"]')!.dataset.family).toBe('ride');
});

test('save with nothing changed calls no endpoint', async () => {
	// spec: activity-feedback / Feedback form on the detail screen / Save on screen (edge: no change)
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await edit();
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(document.querySelector('textarea')).toBeNull());
	expect(fetchMock.mock.calls.some((c) => c[1]?.method === 'PUT')).toBe(false);
});

test('changing sport and feedback saves both', async () => {
	// spec: activity-log / Change the sport of one activity (edge: both parts changed)
	routes['GET /api/activities/a1'] = () => detail();
	routes['PUT /api/activities/a1/sport'] = () =>
		detail({ sport_key: 'orienteering', sport_overridden: true });
	routes['PUT /api/activities/a1/feedback'] = () => detail({ sport_key: 'orienteering' });
	render();
	await edit();
	await pickSport('Orienteering');
	byText('fieldset:first-of-type button', '4').click();
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(document.querySelector('textarea')).toBeNull());
	expect(bodyOf('PUT', '/api/activities/a1/sport')).toEqual({ sport_key: 'orienteering' });
	expect(bodyOf('PUT', '/api/activities/a1/feedback')).toMatchObject({ rpe: 4 });
});

test('track of a run uses the run family', async () => {
	// spec: activity-log / Map of the track / Track in sport color (run stays green)
	routes['GET /api/activities/a1'] = () => detail({ has_streams: true });
	routes['GET /api/activities/a1/streams'] = () => STREAMS;
	render();
	await vi.waitFor(() => expect(document.querySelector('[data-testid="map"]')).not.toBeNull());
	expect(document.querySelector<HTMLElement>('[data-testid="map"]')!.dataset.family).toBe('run');
});

test('feedback failure after a sport change keeps the stored sport on Cancel', async () => {
	// spec: activity-log / Change the sport of one activity (partial save)
	routes['GET /api/activities/a1'] = () => detail();
	routes['PUT /api/activities/a1/sport'] = () =>
		detail({ sport_key: 'orienteering', sport_overridden: true });
	routes['PUT /api/activities/a1/feedback'] = () => {
		throw new Error('x');
	};
	render();
	await edit();
	await pickSport('Orienteering');
	byText('fieldset:first-of-type button', '3').click();
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(document.querySelector('[role=alert]')).not.toBeNull());
	byText('button', 'Cancel').click();
	await vi.waitFor(() => expect(document.querySelector('textarea')).toBeNull());
	expect(text()).toContain('Set manually');
});

test('failed delete shows a delete error, not a load error', async () => {
	// spec: activity-log / Delete on the detail screen (failure)
	routes['GET /api/activities/a1'] = () => detail();
	routes['PUT /api/activities/a1/hidden'] = () => {
		throw new Error('x');
	};
	render();
	await edit();
	byText('button', 'Delete').click();
	await vi.waitFor(() => expect(text()).toContain('Delete activity?'));
	byText('button', 'Confirm').click();
	await vi.waitFor(() => expect(document.querySelector('[role=alert]')).not.toBeNull());
	expect(text()).toContain('Could not delete');
	expect(text()).not.toContain('Could not load');
	expect(nav.goto).not.toHaveBeenCalled();
});
