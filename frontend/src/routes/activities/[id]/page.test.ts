import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { mount, unmount, tick } from 'svelte';
import { readFileSync } from 'node:fs';
import type { ActivityDetail } from '#lib/api.js';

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
	segments: { device: null, detected: [] },
	plan_match: null,
	day_workouts: [],
	workout_link: null,
	livelox_url: null,
	plan: null,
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

test('the planned workout is named under the title', async () => {
	// spec: activity-log / Planned workout on the detail screen / Fulfilled workout
	routes['GET /api/activities/a1'] = () => detail({ workout_name: '10x300 m' });
	render();
	await vi.waitFor(() =>
		expect(document.querySelector('header .planned')?.textContent.trim()).toBe('10x300 m')
	);
});

test('an unplanned activity names no workout', async () => {
	// spec: activity-log / Planned workout on the detail screen / Unplanned activity
	routes['GET /api/activities/a1'] = () => detail({ workout_name: null });
	render();
	await vi.waitFor(() => expect(text()).toContain('Morning run'));
	expect(document.querySelector('header .planned')).toBeNull();
});

const LIVELOX = 'https://www.livelox.com/Viewer/Cup-E1/M18?classId=1&tab=player';

test('the Livelox link of an orienteering run opens in a new tab', async () => {
	// spec: activity-log / Livelox link on the detail screen / Open the link
	routes['GET /api/activities/a1'] = () =>
		detail({ sport_key: 'orienteering', livelox_url: LIVELOX });
	render();
	await vi.waitFor(() => expect(text()).toContain('Morning run'));
	const tag = document.querySelector<HTMLAnchorElement>('header a.tag')!;
	expect([tag.textContent.trim(), tag.getAttribute('href'), tag.target]).toEqual([
		'Livelox',
		LIVELOX,
		'_blank'
	]);
});

test('the Livelox field is there for orienteering only', async () => {
	// spec: activity-log / Livelox link on the detail screen / Other sports
	routes['GET /api/activities/a1'] = () => detail({ livelox_url: LIVELOX });
	render();
	await edit();
	expect(document.querySelector('a.tag')).toBeNull();
	expect(document.querySelector('input[type=url]')).toBeNull();
	await pickSport('Orienteering');
	await vi.waitFor(() => expect(document.querySelector('input[type=url]')).not.toBeNull());
});

test('add and clear the Livelox link', async () => {
	// spec: activity-log / Livelox link on the detail screen / Enter a link
	routes['GET /api/activities/a1'] = () => detail({ sport_key: 'orienteering' });
	routes['PUT /api/activities/a1/livelox'] = (init) =>
		detail({
			sport_key: 'orienteering',
			livelox_url: (JSON.parse(init!.body as string) as { url: string | null }).url
		});
	render();
	const write = async (v: string) => {
		await edit();
		const input = document.querySelector<HTMLInputElement>('input[type=url]')!;
		input.value = v;
		input.dispatchEvent(new Event('input', { bubbles: true }));
		byText('button', 'Save').click();
		await vi.waitFor(() => expect(document.querySelector('textarea')).toBeNull());
	};
	await write(LIVELOX);
	expect(bodyOf('PUT', '/api/activities/a1/livelox')).toEqual({ url: LIVELOX });
	expect(document.querySelector('a.tag')).not.toBeNull();
	await write('');
	expect(document.querySelector('a.tag')).toBeNull();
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
	// spec: activity-log / Edit mode on the detail screen / Sheet on a phone (the shared Dialog)
	expect(document.querySelector('dialog')!.getAttribute('aria-label')).toBe('Edit activity');
	expect(document.querySelector('dialog textarea')).not.toBeNull();
});

const DAY = [
	{ id: 4, name: 'Long run' },
	{ id: 9, name: 'Evening strides' }
];

test('pick the planned workout of the day', async () => {
	// spec: activity-log / Planned workout picker / Pick a workout
	routes['GET /api/activities/a1'] = () => detail({ day_workouts: DAY });
	routes['PUT /api/activities/a1/workout'] = () =>
		detail({
			day_workouts: DAY,
			workout_link: 9,
			segments: { device: segs(2), detected: [] },
			plan_match: { score: 88, approximate: false, workout_name: 'Evening strides' }
		});
	render();
	await edit();
	const picker = document.querySelector<HTMLButtonElement>('[aria-label="Planned workout"]')!;
	expect(picker.textContent?.trim()).toBe('Automatic');
	picker.click();
	await vi.waitFor(() => expect(document.querySelector('[role=option]')).not.toBeNull());
	expect([...document.querySelectorAll('[role=option]')].map((o) => o.textContent?.trim())).toEqual(
		['Automatic', 'Long run', 'Evening strides', 'None']
	);
	byText('[role=option]', 'Evening strides').click();
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(text()).toContain('Plan match 88%'));
	expect(bodyOf('PUT', '/api/activities/a1/workout')).toEqual({ workout_id: 9 });
	expect(fetchMock.mock.calls.some((c) => String(c[0]).endsWith('/feedback'))).toBe(false);
});

test('the current choice is shown and can go back to automatic', async () => {
	// spec: activity-log / Planned workout picker / Current choice shown
	routes['GET /api/activities/a1'] = () => detail({ day_workouts: DAY, workout_link: 0 });
	routes['PUT /api/activities/a1/workout'] = () => detail({ day_workouts: DAY });
	render();
	await edit();
	const picker = document.querySelector<HTMLButtonElement>('[aria-label="Planned workout"]')!;
	expect(picker.textContent?.trim()).toBe('None');
	picker.click();
	await vi.waitFor(() => expect(document.querySelector('[role=option]')).not.toBeNull());
	byText('[role=option]', 'Automatic').click();
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(document.querySelector('textarea')).toBeNull());
	expect(bodyOf('PUT', '/api/activities/a1/workout')).toEqual({ workout_id: null });
});

test('no planned workout picker on a day without a plan', async () => {
	// spec: activity-log / Planned workout picker / Day without a plan
	routes['GET /api/activities/a1'] = () => detail();
	render();
	await edit();
	expect(document.querySelector('[aria-label="Planned workout"]')).toBeNull();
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
	expect(byText('button', 'Reset to Run').parentElement!.querySelector('.trigger')).not.toBeNull();
	byText('button', 'Save').click();
	await vi.waitFor(() => expect(document.querySelector('textarea')).toBeNull());
	expect(bodyOf('PUT', '/api/activities/a1/sport')).toEqual({ sport_key: 'orienteering' });
	expect(fetchMock.mock.calls.some((c) => String(c[0]).endsWith('/feedback'))).toBe(false);
	expect(text()).not.toContain('Set manually');
	expect(document.querySelector('header [data-sport], header .icon svg')).not.toBeNull();
});

test('reset sport to the mapped one', async () => {
	// spec: activity-log / Change the sport of one activity (reset offered)
	routes['GET /api/activities/a1'] = () =>
		detail({ sport_key: 'orienteering', sport_overridden: true });
	routes['PUT /api/activities/a1/sport'] = () => detail();
	render();
	await edit();
	byText('button', 'Reset to Run').click();
	await vi.waitFor(() => expect(byText('button', 'Reset to Run')).toBeUndefined());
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
	await edit();
	expect(byText('button', 'Reset to Run')).toBeDefined();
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
	type: 'warmup',
	start_offset_s: idx * 300,
	duration_s: 300,
	moving_s: 300,
	distance_m: 1000,
	avg_speed: 3.5,
	avg_hr: 150,
	max_hr: 160,
	avg_power: null,
	avg_cadence: null,
	ascent_m: null,
	intensity: 0.8,
	zone: 3,
	corrected: false,
	...over
});
const segs = (n: number, over: Record<string, unknown> = {}) =>
	Array.from({ length: n }, (_, i) => lap(i, over));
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
	// spec: activity-analysis / Laps card on the detail screen / Laps shown
	routes['GET /api/activities/a1'] = () =>
		detail({
			detail_status: 'pending',
			segments: { device: segs(5), detected: segs(7) }
		});
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(5));
	const head = document.querySelector('thead')!.textContent;
	for (const h of ['Type', 'Time', 'Distance', 'Pace', 'Avg HR']) expect(head).toContain(h);
	expect(head).not.toContain('power');
	expect(text()).toContain('4:46 min/km');
	expect(text()).toContain('The recording is not downloaded yet.');
	expect(byText('.toggle button', 'Device').getAttribute('aria-pressed')).toBe('true');
});

test('a lap row has one cell per value and keeps its table roles', async () => {
	// spec: activity-analysis / Laps card on the detail screen / Laps shown (no sideways scroll)
	// spec: activity-analysis / Lap rows fit their card / Wide card, Narrow card (measured in a browser)
	routes['GET /api/activities/a1'] = () =>
		detail({ segments: { device: [{ ...segs(1)[0], avg_power: 250 }], detected: [] } });
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(1));
	expect(document.querySelector('table')!.getAttribute('role')).toBe('table');
	expect(document.querySelectorAll('[role=rowgroup]')).toHaveLength(2);
	expect(document.querySelectorAll('tr[role=row]')).toHaveLength(2);
	expect(document.querySelectorAll('th[role=columnheader]')).toHaveLength(7);
	const cells = [...document.querySelectorAll('tbody td[role=cell]')];
	expect(cells.map((c) => c.className.split(' ')[0])).toEqual([
		'n',
		'type',
		'time',
		'dist',
		'pace',
		'hr',
		'power'
	]);
	expect(cells[4].textContent.replace(/\s/g, ' ').trim()).toMatch(/min\/km$/);
	const css = readFileSync('src/lib/LapsTable.svelte', 'utf8');
	expect(css).toMatch(/section {[^}]*container-type: inline-size/);
	const narrow = css.slice(css.indexOf('@container not (min-width: 34rem)'));
	expect(narrow).toMatch(/\.laps tr {\s*display: grid/);
	expect(narrow).toMatch(
		/\.pace,\s*\.laps \.hr,\s*\.laps \.power {[^}]*grid-row: 2;[^}]*color: var\(--muted\)/
	);
	expect(css).not.toMatch(/@media \(max-width: 480px\)/);
});

test('a single lap is still shown, with the toggle when detected segments exist', async () => {
	// spec: activity-analysis / Laps card on the detail screen / Single lap still shown
	routes['GET /api/activities/a1'] = () =>
		detail({ segments: { device: segs(1), detected: segs(3) } });
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(1));
	expect(byText('.toggle button', 'Detected')).toBeDefined();
});

test('no laps shows the detected segments without a toggle', async () => {
	// spec: activity-analysis / Laps card on the detail screen / No laps shows detected
	routes['GET /api/activities/a1'] = () =>
		detail({ segments: { device: null, detected: segs(3) } });
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(3));
	expect(document.querySelector('.toggle')).toBeNull();
});

test('picking Detected shows the detected segments in table and profile', async () => {
	// spec: activity-analysis / Laps card on the detail screen / Switch to detected
	routes['GET /api/activities/a1'] = () =>
		detail({ segments: { device: segs(5), detected: segs(7) } });
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(5));
	byText('.toggle button', 'Detected').click();
	await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(7));
	expect(document.querySelectorAll('svg[aria-label="Workout profile"] rect')).toHaveLength(7);
});

test('lap rows highlight on hover through the row style', () => {
	// spec: activity-analysis / Laps card on the detail screen / Lap row highlight
	const css = readFileSync('src/lib/LapsTable.svelte', 'utf8');
	expect(css).toMatch(/tbody tr:hover\s*{\s*background: var\(--surface-2\)/);
});

test('hovering a lap row shades that lap on the chart', async () => {
	// spec: activity-analysis / Lap boundaries on the combined chart / Hovered lap shaded on the chart
	withStreams(
		{ time: [0, 1], heartrate: [140, 141] },
		{ segments: { device: segs(5), detected: [] } }
	);
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(5));
	const charts = () => document.querySelector<HTMLElement>('[data-testid="charts"]')!;
	const row = document.querySelectorAll('tbody tr')[2];
	// spec: activity-analysis / Lap rows on a touch screen (scrolling over rows)
	row.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
	await tick();
	expect(charts().dataset.hover).toBe('');
	row.dispatchEvent(new PointerEvent('pointerenter'));
	await vi.waitFor(() => expect(charts().dataset.hover).toBe('600,900'));
	row.dispatchEvent(new PointerEvent('pointerleave'));
	await vi.waitFor(() => expect(charts().dataset.hover).toBe(''));
});

test('match shown in the laps heading, absent without a match', async () => {
	// spec: activity-analysis / Plan match on the detail screen / Match shown, No match
	routes['GET /api/activities/a1'] = () =>
		detail({
			segments: { device: segs(2), detected: [] },
			plan_match: { score: 92, approximate: false, workout_name: '4x8 threshold' }
		});
	render();
	await vi.waitFor(() => expect(text()).toContain('Plan match 92%'));
	expect(document.querySelector('.match')!.getAttribute('title')).toBe('4x8 threshold');
	void unmount(mounted.pop()!);
	document.body.innerHTML = '';
	routes['GET /api/activities/a1'] = () => detail({ segments: { device: segs(2), detected: [] } });
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(2));
	expect(text()).not.toContain('Plan match');
});

test('approximate match carries a tilde', async () => {
	// spec: planner / Plan match on the week tile (approximate)
	routes['GET /api/activities/a1'] = () =>
		detail({
			segments: { device: null, detected: segs(2) },
			plan_match: { score: 70, approximate: true, workout_name: 'W' }
		});
	render();
	await vi.waitFor(() => expect(text()).toContain('Plan match ~70%'));
});

const chips = () => [...document.querySelectorAll('tbody .chip')].map((c) => c.textContent.trim());

test('chips of an interval run show type and zone in step colors', async () => {
	// spec: activity-analysis / Segment type chips / Chips of an interval run
	routes['GET /api/activities/a1'] = () =>
		detail({
			segments: {
				device: [lap(0, { type: 'warmup', zone: null }), lap(1, { type: 'interval', zone: 5 })],
				detected: []
			}
		});
	render();
	await vi.waitFor(() => expect(chips()).toEqual(['Warm up', 'Interval Z5']));
	expect(document.querySelectorAll('tbody .chip')[1].querySelector('.zone')!.textContent).toBe(
		' Z5'
	);
	const css = readFileSync('src/lib/LapsTable.svelte', 'utf8');
	const chip = css.match(/\.chip {[^}]*}/)![0];
	expect(chip).toContain('color-mix(in oklab, var(--c) 22%, transparent)');
	expect(chip).toContain('white-space: nowrap');
	expect(chip).not.toContain('border:');
	const style = document.querySelectorAll<HTMLElement>('tbody .chip')[1].getAttribute('style');
	expect(style).toContain('--step-interval');
});

test('every segment type has its label and step color', async () => {
	// spec: activity-analysis / Segment type chips / Chips of an interval run (all five types)
	const types = ['warmup', 'interval', 'rest', 'cooldown', 'other'];
	const device = types.map((type, i) => lap(i, { type, zone: null }));
	routes['GET /api/activities/a1'] = () => detail({ segments: { device, detected: [] } });
	render();
	await vi.waitFor(() =>
		expect(chips()).toEqual(['Warm up', 'Interval', 'Rest', 'Cool down', 'Other'])
	);
	const colors = [...document.querySelectorAll('tbody .chip')].map((c) => c.getAttribute('style'));
	types.forEach((t, i) => expect(colors[i]).toContain(`var(--step-${t})`));
});

test('correcting a type saves it and redraws the row as corrected', async () => {
	// spec: activity-analysis / Segment type chips / Correct a type
	routes['GET /api/activities/a1'] = () => detail({ segments: { device: segs(3), detected: [] } });
	routes['PUT /api/activities/a1/segments/device/2'] = () =>
		detail({
			segments: {
				device: [lap(0), lap(1), lap(2, { type: 'interval', corrected: true })],
				detected: []
			}
		});
	render();
	await vi.waitFor(() => expect(chips()).toHaveLength(3));
	document.querySelectorAll<HTMLButtonElement>('tbody .trigger')[2].click();
	await vi.waitFor(() => expect(document.querySelector('[role=option]')).not.toBeNull());
	expect([...document.querySelectorAll('[role=option]')].map((o) => o.textContent.trim())).toEqual([
		'Auto',
		'Warm up',
		'Interval',
		'Rest',
		'Cool down',
		'Other'
	]);
	byText('[role=option]', 'Interval').click();
	await vi.waitFor(() => expect(chips()[2]).toBe('Interval Z3'));
	expect(bodyOf('PUT', '/api/activities/a1/segments/device/2')).toEqual({ type: 'interval' });
	expect(document.querySelectorAll('tbody .chip.corrected')).toHaveLength(1);
	// the profile redraws the warm-up lap as an interval in its zone color
	const fills = [...document.querySelectorAll('svg rect')].map((r) => r.getAttribute('fill'));
	expect(fills).toEqual(['var(--step-warmup)', 'var(--step-warmup)', 'var(--zone-3)']);
});

test('picking Auto clears the correction', async () => {
	// spec: activity-analysis / Segment type chips / Back to auto
	routes['GET /api/activities/a1'] = () =>
		detail({ segments: { device: [lap(0, { type: 'interval', corrected: true })], detected: [] } });
	routes['PUT /api/activities/a1/segments/device/0'] = () =>
		detail({ segments: { device: [lap(0)], detected: [] } });
	render();
	await vi.waitFor(() => expect(document.querySelector('.chip.corrected')).not.toBeNull());
	document.querySelector<HTMLButtonElement>('tbody .trigger')!.click();
	await vi.waitFor(() => expect(document.querySelector('[role=option]')).not.toBeNull());
	byText('[role=option]', 'Auto').click();
	await vi.waitFor(() => expect(document.querySelector('.chip.corrected')).toBeNull());
	expect(bodyOf('PUT', '/api/activities/a1/segments/device/0')).toEqual({ type: null });
	expect(chips()).toEqual(['Warm up Z3']);
});

test('power column only when a lap has power', async () => {
	// spec: activity-analysis / Laps card on the detail screen (power column)
	routes['GET /api/activities/a1'] = () =>
		detail({
			segments: { device: [lap(0), lap(1, { avg_power: 210 })], detected: [] },
			sport_key: 'indoor_ride'
		});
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

const marks = () => document.querySelector<HTMLElement>('[data-testid=charts]')?.dataset.marks;

test('the chart marks follow the chosen source and skip the first segment', async () => {
	// spec: activity-analysis / Lap boundaries on the combined chart / Lines follow the toggle
	withStreams(
		{ time: [0, 1] },
		{ segments: { device: segs(3), detected: segs(2, { start_offset_s: 100 }) } }
	);
	render();
	await vi.waitFor(() => expect(marks()).toBe('300,600'));
	byText('.toggle button', 'Detected').click();
	await vi.waitFor(() => expect(marks()).toBe('100'));
});

test('a failed retype shows its own error, not the feedback one', async () => {
	// spec: activity-analysis / Segment type chips / Correct a type (failure)
	routes['GET /api/activities/a1'] = () => detail({ segments: { device: segs(2), detected: [] } });
	routes['PUT /api/activities/a1/segments/device/1'] = () => {
		throw new Error('boom');
	};
	render();
	await vi.waitFor(() => expect(chips()).toHaveLength(2));
	document.querySelectorAll<HTMLButtonElement>('tbody .trigger')[1].click();
	await vi.waitFor(() => expect(document.querySelector('[role=option]')).not.toBeNull());
	byText('[role=option]', 'Rest').click();
	await vi.waitFor(() => expect(text()).toContain('Could not save the segment type'));
	expect(document.querySelectorAll('[role=alert]')).toHaveLength(1);
});

test('one segment gives no chart marks', async () => {
	// spec: activity-analysis / Lap boundaries on the combined chart / One segment, no line
	withStreams({ time: [0, 1] }, { segments: { device: null, detected: segs(1) } });
	render();
	await vi.waitFor(() => expect(marks()).toBe(''));
});

test('zones and laps are separate blocks with their own headings', async () => {
	// spec: activity-analysis / Laps card on the detail screen / Zones and laps apart
	routes['GET /api/activities/a1'] = () =>
		detail({
			zones: { hr: [{ zone: 1, low: 0, high: 120, secs: 60 }] },
			segments: { device: segs(2), detected: [] }
		});
	render();
	await vi.waitFor(() => expect(text()).toContain('Laps'));
	const heads = [...document.querySelectorAll('.analysis h3')].map((h) => h.textContent);
	expect(heads).toEqual(['Laps', 'Heart rate zones']);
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

const held = <T>() => {
	let release!: (v: T) => void;
	const promise = new Promise<T>((r) => (release = r));
	return { promise, release };
};

test('header, summary, chart, zones and laps show placeholders until the detail arrives', async () => {
	// spec: app-shell / Skeleton placeholders / Activity detail loading
	const d = held<unknown>();
	routes['GET /api/activities/a1'] = () => d.promise;
	render();
	await vi.waitFor(() => expect(document.querySelector('[aria-busy=true]')).not.toBeNull());
	const busy = document.querySelector('[aria-busy=true]')!;
	expect(busy.querySelectorAll('header .skeleton').length).toBeGreaterThan(0);
	expect(busy.querySelectorAll('dl .skeleton').length).toBeGreaterThan(0);
	expect(busy.querySelectorAll('.analysis .skeleton')).toHaveLength(2); // zones and laps
	expect(busy.querySelectorAll('.skeleton').length).toBeGreaterThan(6); // chart area too
	d.release(detail());
	await vi.waitFor(() => expect(text()).toContain('Distance'));
	expect(document.querySelector('.skeleton')).toBeNull();
});

test('the whole page keeps its placeholders until the streams arrive', async () => {
	// spec: app-shell / Skeleton placeholders / Charts load after the detail
	const s = held<unknown>();
	routes['GET /api/activities/a1'] = () =>
		detail({ has_streams: true, sport_key: 'indoor_ride', mapped_sport_key: 'indoor_ride' });
	routes['GET /api/activities/a1/streams'] = () => s.promise;
	render();
	await vi.waitFor(() => expect(document.querySelector('.content')).not.toBeNull());
	expect(document.querySelector('.content')!.classList).toContain('hold');
	expect(document.querySelector('[aria-busy=true] .cols .right .skeleton')).not.toBeNull(); // map slot
	s.release(STREAMS);
	await vi.waitFor(() => expect(document.querySelector('.content:not(.hold)')).not.toBeNull());
	expect(document.querySelector('[data-testid="charts"]')).not.toBeNull();
	expect(document.querySelector('.skeleton')).toBeNull();
});

test('the map gets the metric values of its points and draws once the page is shown', async () => {
	// spec: activity-log / Track draws itself / Open an activity
	routes['GET /api/activities/a1'] = () => detail({ has_streams: true });
	routes['GET /api/activities/a1/streams'] = () => ({
		sample_count: 3,
		channels: {
			velocity: [3, 4, 5],
			heartrate: [100, 110, 120],
			lat: [52, null, 52.1],
			lng: [21, null, 21.1]
		}
	});
	render();
	await vi.waitFor(() => expect(document.querySelector('.content:not(.hold)')).not.toBeNull());
	const map = document.querySelector<HTMLElement>('[data-testid="map"]')!;
	await vi.waitFor(() => expect(map.dataset.shown).toBe('true'));
	expect(map.dataset.speed).toBe('[3,5]');
	expect(map.dataset.heartrate).toBe('[100,120]');
});

const source = (name: string) => readFileSync(`src/${name}`, 'utf8');
const PAGE = 'routes/activities/[id]/+page.svelte';
const labels = (sel: string) =>
	[...document.querySelectorAll(`${sel} dt`)].map((d) => d.textContent);

test('a run shows distance, time and pace as main figures', async () => {
	// spec: activity-log / Activity summary hierarchy / Run summary
	routes['GET /api/activities/a1'] = () =>
		detail({ distance_m: 12100, avg_power_w: 250, load: 64, load_method: 'hr' });
	render();
	await vi.waitFor(() => expect(text()).toContain('12.1 km'));
	expect(labels('dl.main')).toEqual(['Distance', 'Moving time', 'Pace']);
	expect(labels('dl.rest')).toEqual([
		'Elapsed time',
		'Elevation gain',
		'Avg heart rate',
		'Max heart rate',
		'Avg power',
		'Load'
	]);
	const css = source(PAGE);
	expect(css).toMatch(/\.main dd :global\(\.num\) {[^}]*font-size: var\(--text-xl\)/);
	expect(css).toMatch(/\.rest dd {[^}]*font-size: var\(--text-md\)/);
});

test('without distance moving time is the main figure', async () => {
	// spec: activity-log / Activity summary hierarchy / No distance
	routes['GET /api/activities/a1'] = () => detail({ distance_m: null });
	render();
	await vi.waitFor(() => expect(text()).toContain('50 min'));
	expect(labels('dl.main')).toEqual(['Moving time']);
	expect(document.querySelectorAll('dl.main > *')).toHaveLength(1); // no empty place
});

test('zones take one third and laps two thirds from 60rem of content, stacked below', () => {
	// spec: activity-analysis / Zones beside wider laps / Desktop
	// spec: activity-analysis / Zones beside wider laps / Plan view on a phone
	const css = source(PAGE);
	expect(css).toMatch(/\.stage {[^}]*container-type: inline-size/);
	expect(css).toMatch(/\.analysis {[^}]*grid-template-columns: minmax\(0, 1fr\)/);
	expect(css).toMatch(
		/@container \(min-width: 60rem\)[\s\S]*\.analysis {\s*grid-template-columns: minmax\(0, 2fr\) minmax\(16rem, 1fr\)/
	);
	expect(css).not.toContain('@media (min-width: 768px)');
});

test('zone rows share their columns and drop the bar to its own line in a narrow card', () => {
	// spec: activity-analysis / Lap rows fit their card / Narrow zone card (measured in a browser)
	const css = source('lib/ZoneBars.svelte');
	expect(css).toMatch(/\.row {[^}]*grid-template-columns: subgrid;[^}]*white-space: nowrap/);
	expect(css).toMatch(/\.row {[^}]*row-gap: var\(--space-1\)/);
	expect(css).toMatch(/@container \(max-width: 24rem\)[\s\S]*\.bar {\s*grid-column: 1 \/ -1/);
});

test('without laps the laps slot is empty, so the zones take its place', async () => {
	// spec: activity-analysis / Zones beside wider laps (no laps)
	routes['GET /api/activities/a1'] = () =>
		detail({ zones: { hr: [{ zone: 1, low: 0, high: 120, secs: 60 }] } });
	render();
	await vi.waitFor(() => expect(document.querySelector('.content .zones section')).not.toBeNull());
	// Svelte leaves a whitespace text node, so the rule must look at elements only
	expect(document.querySelector('.content .laps')!.childElementCount).toBe(0);
	expect(source(PAGE)).toMatch(/\.laps:not\(:has\(\*\)\) {\s*display: none/);
});

test('the laps come right after the combined chart and before the zones', async () => {
	// spec: activity-analysis / Laps under the chart / Phone on its side, Order on a desktop
	routes['GET /api/activities/a1'] = () =>
		detail({
			has_streams: true,
			sport_key: 'indoor_ride',
			mapped_sport_key: 'indoor_ride',
			zones: { hr: [{ zone: 1, low: 0, high: 120, secs: 60 }] },
			segments: { device: segs(2), detected: [] }
		});
	routes['GET /api/activities/a1/streams'] = () => STREAMS;
	render();
	await vi.waitFor(() => expect(document.querySelector('.content:not(.hold)')).not.toBeNull());
	const chart = document.querySelector('[data-testid="charts"]')!;
	const analysis = document.querySelector('.content .analysis')!;
	expect(chart.compareDocumentPosition(analysis) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	expect([...analysis.children].map((c) => c.className.split(' ')[0])).toEqual(['laps', 'zones']);
});

test('a phone step row has length and target under the chip and no power', async () => {
	// spec: activity-analysis / Plan steps on a phone / Narrow step row
	planned();
	render();
	await vi.waitFor(() => expect(rows()).toHaveLength(3));
	const sub = rows()[1].querySelector('.type .sub')!;
	expect([...sub.children].map((c) => c.textContent.trim())).toEqual(['5:00', '250-265w']);
	const css = source('lib/LapsTable.svelte');
	const phone = css.slice(css.indexOf('@container not (min-width: 42rem)'));
	expect(phone).toMatch(/\.wide {\s*display: none/);
	expect(phone).toMatch(/\.sub {\s*display: flex/);
	const head = [...document.querySelectorAll('thead th:not(.wide)')].map((c) => c.textContent);
	expect(head).toEqual(['Step', 'Time', 'Avg HR', 'Speed', 'Score']);
});

test('charts are revealed left to right on their lasting plot box, unless motion is reduced', () => {
	// spec: activity-analysis / Charts draw themselves / Open an activity
	// spec: activity-analysis / Charts draw themselves / Toggle a metric
	// spec: activity-analysis / Charts draw themselves / Reduced motion
	const css = source(PAGE);
	const motion = css.slice(css.indexOf('(prefers-reduced-motion: no-preference)'));
	expect(motion).toMatch(
		/\.content:not\(\.hold\) :global\(\.plot\) {\s*animation: draw 900ms ease-out backwards/
	);
	expect(motion).toMatch(/from {\s*clip-path: inset\(0 100% 0 0\)/);
	// uPlot rebuilds inside `.plot`, so a toggle does not restart the animation
	for (const chart of ['lib/ActivityChart.svelte', 'lib/MetricChart.svelte'])
		expect(source(chart)).toContain('<div bind:this={wrap} class="plot"></div>');
});

const pstep = (over: Record<string, unknown> = {}) => ({
	type: 'interval',
	duration_s: 300,
	intensity: 1,
	target: '250-265w',
	lap: false,
	...over
});
const PLAN = {
	workout_name: 'Sweet spot',
	planned_duration_s: 3900,
	planned_load: 62,
	steps: [
		pstep({ type: 'warmup', target: null }),
		pstep(),
		pstep({ type: 'cooldown', target: null })
	],
	source: 'device',
	step_scores: [100, 98, 64]
};
const planned = (plan: Record<string, unknown> = {}, over: Record<string, unknown> = {}) => {
	routes['GET /api/activities/a1'] = () => {
		const d = detail({
			sport_key: 'indoor_ride',
			moving_time_s: 3780,
			load: 60,
			load_method: 'power',
			segments: {
				device: [
					lap(0, { type: 'warmup', duration_s: 600, avg_power: 150 }),
					lap(1, { type: 'interval', duration_s: 300, avg_power: 261, avg_hr: 170 }),
					lap(2, { type: 'cooldown', duration_s: 300, avg_power: 120 })
				],
				detected: segs(7)
			},
			plan_match: { score: 90, approximate: false, workout_name: 'Sweet spot' },
			plan: { ...PLAN, ...plan },
			...over
		}) as unknown as ActivityDetail;
		if (d.plan?.source && !d.plan.done) d.plan.done = d.segments[d.plan.source]!;
		return d;
	};
};
const toggle = () =>
	[...document.querySelectorAll('.toggle button')].map((b) => b.textContent.trim());
const rows = () => [...document.querySelectorAll('tbody tr')];

test('Plan is chosen on opening and offered with Device and Detected', async () => {
	// spec: activity-analysis / Laps card on the detail screen / Plan chosen on opening
	planned();
	render();
	await vi.waitFor(() => expect(toggle()).toEqual(['Plan', 'Device', 'Detected']));
	expect(byText('.toggle button', 'Plan').getAttribute('aria-pressed')).toBe('true');
});

test('no Plan option without a comparison', async () => {
	// spec: activity-analysis / Laps card on the detail screen / No plan option without a comparison
	routes['GET /api/activities/a1'] = () =>
		detail({ segments: { device: segs(5), detected: segs(7) } });
	render();
	await vi.waitFor(() => expect(toggle()).toEqual(['Device', 'Detected']));
});

test('the planned profile spans its share of the done profile', async () => {
	// spec: activity-analysis / Plan view in the laps card / Two profiles on one axis
	planned(
		{ steps: [pstep({ duration_s: 3600 })], step_scores: [100] },
		{ segments: { device: [lap(0, { duration_s: 3960 })], detected: [] } }
	);
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('.profile')).toHaveLength(2));
	const [p, d] = [...document.querySelectorAll<HTMLElement>('.profile')];
	expect(p.style.width).toBe(`${(3600 / 3960) * 100}%`);
	expect(d.style.width).toBe('100%');
});

test('the plan view has no totals line', async () => {
	// spec: activity-analysis / Plan view in the laps card / No totals line
	planned();
	render();
	await vi.waitFor(() => expect(rows()).toHaveLength(3));
	expect(text()).not.toMatch(/Planned \d|Done \d/);
});

test('step rows pair the plan with what was done', async () => {
	// spec: activity-analysis / Plan step table / Step rows
	planned();
	render();
	await vi.waitFor(() => expect(rows()).toHaveLength(3));
	const cells = [...rows()[1].querySelectorAll('td')].map((c) =>
		c.textContent.trim().replaceAll('\u00a0', ' ')
	);
	cells[0] = rows()[1].querySelector('.chip')!.textContent.trim(); // the cell also holds the phone line
	expect(cells).toEqual([
		'Interval',
		'5:00',
		'250-265w',
		'5:00',
		'170 bpm',
		'261 W',
		'12.6 km/h',
		'98'
	]);
	expect(rows()[1].querySelector('.score')!.className).toContain('good');
});

test('a step without a target shows a dash', async () => {
	// spec: activity-analysis / Plan step table / Step without target
	planned();
	render();
	await vi.waitFor(() => expect(rows()).toHaveLength(3));
	expect(rows()[2].querySelector('.target')!.textContent.trim()).toBe('-');
});

test('a weak step is scored in the danger color', async () => {
	// spec: activity-analysis / Plan step table / Weak step
	planned();
	render();
	await vi.waitFor(() => expect(rows()).toHaveLength(3));
	expect(rows()[2].querySelector('.score')!.className).toContain('bad');
	const css = readFileSync('src/lib/LapsTable.svelte', 'utf8');
	expect(css).toMatch(/\.bad\s*{\s*color: var\(--danger\)/);
});

test('hovering a step row shades its segment on the chart', async () => {
	// spec: activity-analysis / Plan step table / Row highlight with the chart
	planned({}, { has_streams: true });
	routes['GET /api/activities/a1/streams'] = () => ({
		sample_count: 2,
		channels: { time: [0, 1], heartrate: [140, 141] }
	});
	render();
	await vi.waitFor(() => expect(rows()).toHaveLength(3));
	// spec: activity-analysis / Lap rows on a touch screen (scrolling over step rows)
	rows()[1].dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
	await tick();
	expect(document.querySelector<HTMLElement>('[data-testid="charts"]')!.dataset.hover).toBe('');
	rows()[1].dispatchEvent(new PointerEvent('pointerenter'));
	await vi.waitFor(() =>
		expect(document.querySelector<HTMLElement>('[data-testid="charts"]')!.dataset.hover).toBe(
			'300,600'
		)
	);
});

// a tap or click as the browser sends it: pointerdown, then click
const press = async (el: Element, pointerType = 'touch') => {
	el.dispatchEvent(new PointerEvent('pointerdown', { pointerType, bubbles: true }));
	el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
	await tick();
};
const hovered = () => document.querySelector<HTMLElement>('[data-testid="charts"]')!.dataset.hover;
const picked = () => [...document.querySelectorAll('tbody tr')].map((r) => r.matches('.picked'));

test('press a lap, then press it again', async () => {
	// spec: activity-analysis / Lap rows on a touch screen / Press a lap
	// spec: activity-analysis / Lap rows on a touch screen / Press again
	withStreams(
		{ time: [0, 1], heartrate: [140, 141] },
		{ segments: { device: segs(5), detected: [] } }
	);
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(5));
	const rows = document.querySelectorAll('tbody tr');
	await press(rows[2], 'mouse'); // a mouse click picks nothing, hover already shades
	expect(hovered()).toBe('');
	await press(rows[2]);
	await vi.waitFor(() => expect(hovered()).toBe('600,900'));
	expect(picked()).toEqual([false, false, true, false, false]);
	await press(rows[3]);
	await vi.waitFor(() => expect(hovered()).toBe('900,1200'));
	expect(picked()).toEqual([false, false, false, true, false]);
	await press(rows[3].querySelector('button')!); // the type picker is its own control
	expect(hovered()).toBe('900,1200');
	await press(rows[3]);
	await vi.waitFor(() => expect(hovered()).toBe(''));
	expect(picked()).toEqual([false, false, false, false, false]);
});

test('press a step row on a touch screen', async () => {
	// spec: activity-analysis / Lap rows on a touch screen / Press a lap
	planned({}, { has_streams: true });
	routes['GET /api/activities/a1/streams'] = () => ({
		sample_count: 2,
		channels: { time: [0, 1], heartrate: [140, 141] }
	});
	render();
	await vi.waitFor(() => expect(rows()).toHaveLength(3));
	await press(rows()[1]);
	await vi.waitFor(() => expect(hovered()).toBe('300,600'));
	expect(rows()[1].matches('.picked')).toBe(true);
	await press(rows()[1]);
	await vi.waitFor(() => expect(hovered()).toBe(''));
});

test('a step without a score is shown next to its own lap', async () => {
	// spec: activity-segments / Plan match score / Distance steps without a target
	planned({
		steps: [pstep({ type: 'warmup' }), pstep({ duration_s: 0 }), pstep({ type: 'cooldown' })],
		step_scores: [90, null, 80]
	});
	render();
	await vi.waitFor(() => expect(rows()).toHaveLength(3));
	['150', '261', '120'].forEach((w, i) => expect(rows()[i].textContent).toContain(w));
	expect(rows()[1].textContent).not.toContain('0:00');
});

test('a distance step shows its distance and its joined laps', async () => {
	// spec: activity-analysis / Plan step table / Distance step
	// spec: activity-analysis / Plan step table / Step done in several laps
	planned(
		{
			steps: [pstep({ type: 'warmup' }), pstep({ duration_s: 57, distance_m: 300 })],
			step_scores: [100, 100],
			done: [lap(0, { duration_s: 400 }), lap(1, { start_offset_s: 400, duration_s: 57 })]
		},
		{
			segments: {
				device: [
					lap(0, { duration_s: 300 }),
					lap(1, { start_offset_s: 300, duration_s: 100 }),
					lap(2, { start_offset_s: 400, duration_s: 57 })
				],
				detected: []
			},
			has_streams: true
		}
	);
	routes['GET /api/activities/a1/streams'] = () => ({
		sample_count: 2,
		channels: { time: [0, 1], heartrate: [140, 141] }
	});
	render();
	await vi.waitFor(() => expect(rows()).toHaveLength(2));
	const cells = (n: number) =>
		[...rows()[n].querySelectorAll('td')].map((c) =>
			c.textContent.trim().replaceAll('\u00a0', ' ')
		);
	expect(cells(0)[3]).toBe('6:40');
	expect(cells(1)[1]).toBe('300 m');
	expect(cells(1)[3]).toBe('0:57');
	await press(rows()[0]);
	await vi.waitFor(() => expect(hovered()).toBe('0,400'));
});

test('laps that differ from the steps show profiles and a note, no table', async () => {
	// spec: activity-analysis / Approximate plan view / Laps differ from steps
	planned({ source: null, step_scores: null });
	render();
	await vi.waitFor(() => expect(text()).toContain('Laps do not follow the plan steps'));
	expect(document.querySelectorAll('.profile')).toHaveLength(2);
	expect(document.querySelector('table')).toBeNull();
});
