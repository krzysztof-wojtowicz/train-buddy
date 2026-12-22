import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { mount, unmount } from 'svelte';

const params = vi.hoisted(() => ({ id: 'a1' }));
const nav = vi.hoisted(() => ({ goto: vi.fn(() => Promise.resolve()) }));
vi.mock('$app/state', () => ({ page: { params } }));
vi.mock('$app/navigation', () => nav);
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
	avg_gap_speed: null,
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
	await vi.waitFor(() => expect(text()).toContain('Distance'));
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
	// spec: activity-analysis / Charts need the recording / Details not downloaded yet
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
	document.querySelector<HTMLButtonElement>('[data-testid="hover"]')!.click();
	// spec: activity-analysis / Charts synchronized with the map / Hover synchronizes charts and map (wiring)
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
	expect(document.querySelector('[data-device-icon]')).toBeNull();
	expect(text()).toContain('Forerunner 965');
});

test('date and device on one line, dot between them', async () => {
	// spec: activity-log / Date and device line / Date and device on one line
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await vi.waitFor(() => expect(text()).toContain('Forerunner 965'));
	const [date, device] = document.querySelectorAll('.meta > div > span');
	expect(date.textContent).toContain('20 Dec 2026');
	expect(device.querySelector('.dot')?.textContent).toBe('·');
	expect(device.querySelector('svg')).toBeNull();
});

test('no device name: no dot and no device text', async () => {
	// spec: activity-log / Date and device line / Date and device on one line (no device)
	routes['GET /api/activities/a1'] = () => detail({ device: { name: null, kind: null } });
	render();
	await vi.waitFor(() => expect(text()).toContain('20 Dec 2026'));
	expect(document.querySelector('.meta .dot')).toBeNull();
});

test('summary value with the label above', async () => {
	// spec: activity-log / Activity detail screen / Summary value with label above
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await vi.waitFor(() => expect(text()).toContain('Distance'));
	const dd = byText('dt', 'Distance').nextElementSibling!;
	expect(dd.tagName).toBe('DD');
	expect(dd.textContent?.replaceAll('\u00a0', ' ')).toBe('10.0 km');
});

test('load among the summary values', async () => {
	// spec: activity-log / Training load on the activity screens / Load among the summary values
	routes['GET /api/activities/a1'] = () => detail({ load: 64, load_method: 'hr' });
	render();
	await vi.waitFor(() => expect(text()).toContain('Load'));
	expect(byText('dt', 'Load').nextElementSibling?.textContent?.replaceAll('\u00a0', ' ')).toBe(
		'64 HR'
	);
	expect(document.querySelector('header')!.textContent).not.toContain('64');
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
	await vi.waitFor(() => expect(text()).toContain('Distance'));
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
	expect(document.querySelector<HTMLInputElement>('.field input')!.value).toBe('Morning run');
	expect(document.querySelectorAll('[aria-label="Feel"] button')).toHaveLength(5);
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
	expect(text()).not.toContain('from intervals.icu');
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

test.each([
	[1, '0%'],
	[10, '100%']
])('rpe colored by effort (%i)', async (rpe, p) => {
	// spec: activity-feedback / RPE color and comment label / RPE colored by effort
	routes['GET /api/activities/a1'] = () => withFeedback({ rpe });
	render();
	await vi.waitFor(() => expect(document.querySelector('.effort')).not.toBeNull());
	const e = document.querySelector<HTMLElement>('.effort')!;
	expect(e.textContent).toBe(String(rpe));
	expect(e.style.getPropertyValue('--effort')).toBe(p);
});

test('comment labeled and feel with label', async () => {
	// spec: activity-feedback / RPE color and comment label / Comment labeled
	routes['GET /api/activities/a1'] = () => withFeedback({ feel: 4, comment: 'Legs heavy' });
	render();
	await vi.waitFor(() => expect(text()).toContain('Legs heavy'));
	expect(byText('p', 'Comment').nextElementSibling?.textContent).toBe('Legs heavy');
	expect(document.querySelector('.feel')?.textContent).toContain('Good');
	expect(text()).not.toContain('Feedback');
});

test('rename on screen', async () => {
	// spec: activity-log / Rename an activity / Rename on screen
	routes['GET /api/activities/a1'] = () => detail();
	routes['PUT /api/activities/a1/name'] = () => detail({ name: 'Tempo 3x10' });
	render();
	await edit();
	const input = document.querySelector<HTMLInputElement>('input')!;
	expect(input.value).toBe('Morning run');
	input.value = 'Tempo 3x10';
	input.dispatchEvent(new Event('input', { bubbles: true }));
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(document.querySelector('textarea')).toBeNull());
	expect(bodyOf('PUT', '/api/activities/a1/name')).toEqual({ name: 'Tempo 3x10' });
	expect(document.querySelector('h1')!.textContent).toBe('Tempo 3x10');
	expect(fetchMock.mock.calls.some((c) => String(c[0]).endsWith('/feedback'))).toBe(false);
});

test('no comment', async () => {
	// spec: activity-feedback / Feedback form on the detail screen / No comment
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await vi.waitFor(() => expect(text()).toContain('Distance'));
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
	await vi.waitFor(() =>
		expect(byText('dt', 'Load').nextElementSibling?.textContent?.replaceAll('\u00a0', ' ')).toBe(
			'90 RPE'
		)
	);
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

const lap = (idx: number, over: Record<string, unknown> = {}) => ({
	idx,
	start_offset_s: idx * 300,
	elapsed_s: 300,
	moving_s: 300,
	distance_m: 1000,
	avg_speed: 3.5,
	avg_hr: 150,
	max_hr: 160,
	avg_power: null,
	avg_cadence: null,
	ascent_m: null,
	...over
});
const metricKeys = () =>
	[...document.querySelectorAll<HTMLElement>('[data-testid="metric"]')].map((e) => e.dataset.key);
const withStreams = (channels: Record<string, number[]>, over: Record<string, unknown> = {}) => {
	routes['GET /api/activities/a1'] = () => detail({ has_streams: true, ...over });
	routes['GET /api/activities/a1/streams'] = () => ({ sample_count: 2, channels });
};

test('heart-rate zones shown with time and share', async () => {
	// spec: activity-analysis / Zones on the detail screen / Heart-rate zones shown
	routes['GET /api/activities/a1'] = () =>
		detail({
			zones: {
				hr: [
					{ zone: 1, low: 0, high: 135, secs: 1800 },
					{ zone: 2, low: 135, high: 150, secs: 1200 }
				]
			}
		});
	render();
	await vi.waitFor(() => expect(text()).toContain('Heart rate zones'));
	expect(text()).toContain('Z2');
	expect(text()).toContain('135-150 bpm');
	expect(text()).toContain('20:00');
	expect(text()).toContain('40 %');
});

test('no zone section without zones', async () => {
	// spec: activity-analysis / Zones on the detail screen / Activity without zones
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await vi.waitFor(() => expect(text()).toContain('Morning run'));
	expect(text()).not.toContain('zones');
});

test('laps table lists the laps, also while the recording is pending', async () => {
	// spec: activity-analysis / Laps table on the detail screen / Laps shown
	routes['GET /api/activities/a1'] = () =>
		detail({ detail_status: 'pending', laps: [0, 1, 2, 3, 4].map((i) => lap(i)) });
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(5));
	const head = document.querySelector('thead')!.textContent;
	for (const h of ['Time', 'Distance', 'Pace', 'Avg HR']) expect(head).toContain(h);
	expect(head).not.toContain('power');
	expect(text()).toContain('4:46 min/km');
	expect(text()).toContain('The recording is not downloaded yet.');
});

test('a single lap is not shown as a table', async () => {
	// spec: activity-analysis / Laps table on the detail screen / Single lap hidden
	routes['GET /api/activities/a1'] = () => detail({ laps: [lap(0)] });
	render();
	await vi.waitFor(() => expect(text()).toContain('Morning run'));
	expect(document.querySelector('table')).toBeNull();
});

test('power column only when a lap has power', async () => {
	// spec: activity-analysis / Laps table on the detail screen / power column only with power
	routes['GET /api/activities/a1'] = () =>
		detail({ laps: [lap(0), lap(1, { avg_power: 210 })], sport_key: 'indoor_ride' });
	render();
	await vi.waitFor(() =>
		expect(document.querySelector('thead')?.textContent).toContain('Avg power')
	);
	expect(text()).toContain('210 W');
	expect(document.querySelector('thead')!.textContent).toContain('Speed');
});

test('run with running dynamics shows its small charts with the payload GAP average', async () => {
	// spec: activity-analysis / Per-metric charts / Run with running dynamics
	withStreams(
		{
			time: [0, 1],
			cadence: [85, 86],
			velocity: [3, 3],
			grade: [0, 1],
			stance_time: [240, 250],
			stance_balance: [49, 50],
			vertical_oscillation: [85, 86],
			vertical_ratio: [8, 8],
			step_length: [1200, 1210]
		},
		{ avg_gap_speed: 4 }
	);
	render();
	await vi.waitFor(() => expect(metricKeys()).toHaveLength(7));
	expect(metricKeys()).toEqual([
		'cadence',
		'gap',
		'stance_time',
		'stance_balance',
		'vertical_oscillation',
		'vertical_ratio',
		'step_length'
	]);
	const gap = document.querySelector<HTMLElement>('[data-key="gap"]')!;
	expect(gap.dataset.average).toBe('250'); // 4 m/s from the payload, not the computed mean
});

test('zones and laps are separate blocks with their own headings', async () => {
	// spec: activity-analysis / Laps table on the detail screen / Zones and laps apart
	routes['GET /api/activities/a1'] = () =>
		detail({
			zones: { hr: [{ zone: 1, low: 0, high: 120, secs: 60 }] },
			laps: [
				{ idx: 0, elapsed_s: 300, distance_m: 1000, avg_speed: 3, avg_hr: 140, avg_power: null },
				{ idx: 1, elapsed_s: 300, distance_m: 1000, avg_speed: 3, avg_hr: 150, avg_power: null }
			]
		});
	render();
	await vi.waitFor(() => expect(text()).toContain('Laps'));
	const heads = [...document.querySelectorAll('.analysis h3')].map((h) => h.textContent);
	expect(heads).toEqual(['Heart rate zones', 'Laps']);
	expect(document.querySelectorAll('.analysis section')).toHaveLength(2);
});

test('ride shows cadence only among the small charts', async () => {
	// spec: activity-analysis / Per-metric charts / Ride shows cadence only
	withStreams(
		{ time: [0, 1], cadence: [90, 91], velocity: [8, 8], grade: [1, 1] },
		{
			sport_key: 'indoor_ride',
			mapped_sport_key: 'indoor_ride'
		}
	);
	render();
	await vi.waitFor(() => expect(metricKeys()).toEqual(['cadence']));
});

test('no small charts without their channels', async () => {
	// spec: activity-analysis / Per-metric charts / Nothing to show
	withStreams({ time: [0, 1], heartrate: [100, 101] });
	render();
	await vi.waitFor(() => expect(document.querySelector('[data-testid="charts"]')).not.toBeNull());
	expect(metricKeys()).toEqual([]);
});

test('hovering a small chart moves the map marker and the other charts', async () => {
	// spec: activity-analysis / Charts synchronized with the map / Hover synchronizes charts and map
	withStreams({ time: [0, 1], cadence: [85, 86], lat: [52, 52.1], lng: [21, 21.1] });
	render();
	await vi.waitFor(() => expect(metricKeys()).toEqual(['cadence']));
	document.querySelector<HTMLButtonElement>('[data-testid="metric-hover"]')!.click();
	await vi.waitFor(() =>
		expect(document.querySelector<HTMLElement>('[data-testid="map"]')!.dataset.marker).toBe(
			'[21.1,52.1]'
		)
	);
	expect(document.querySelector<HTMLElement>('[data-testid="metric"]')!.dataset.index).toBe('1');
});

test('pace zones are shown as pace, not speed', async () => {
	// spec: activity-analysis / Zones on the detail screen / Heart-rate zones shown (pace zones)
	routes['GET /api/activities/a1'] = () =>
		detail({
			zones: {
				pace: [
					{ zone: 1, low: 0, high: 2.5, secs: 600 },
					{ zone: 2, low: 2.5, high: 4, secs: 600 },
					{ zone: 3, low: 4, high: null, secs: 600 }
				]
			}
		});
	render();
	await vi.waitFor(() => expect(text()).toContain('Pace zones'));
	expect(text()).toContain('> 6:40 min/km');
	expect(text()).toContain('4:10-6:40 min/km');
	expect(text()).toContain('< 4:10 min/km');
});
