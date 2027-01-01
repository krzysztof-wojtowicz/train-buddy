import checkInSource from '#lib/CheckInCard.svelte?raw';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { formatLocalDate } from '#lib/locale.js';
import { addDays, isoDate } from '#lib/locale.js';
import { WEATHER_ICONS } from '#lib/weather.js';
import weatherSource from '../../../../backend/app/domain/weather.py?raw';
import Page from './+page.svelte';

const today = isoDate(new Date());
const EMPTY = {
	energy: null,
	soreness: null,
	stress: null,
	mood: null,
	alcohol: null,
	note: ''
};
const workout = (id: number, name: string, over: Record<string, unknown> = {}) => ({
	id,
	date: today,
	sport_key: 'run',
	name,
	duration_s: 3600,
	load: 55,
	estimate: { segments: [{ type: 'interval', duration_s: 3600, intensity: 0.7 }] },
	status: 'planned',
	activity: null,
	...over
});
const week = (days: Record<string, object[]>) => [
	{ days: Object.entries(days).map(([date, workouts]) => ({ date, workouts, unplanned: [] })) }
];
const readiness = (over: Record<string, unknown> = {}) => ({
	date: today,
	score: 79,
	level: 'Ready',
	provisional: false,
	parts: { hrv: 80, sleep: 77, load: 90, rhr: 100, check_in: null },
	...over
});

// The stored day of the check-in, and every body that was PUT.
let stored: Record<string, unknown>;
let puts: Record<string, unknown>[];
let routes: Record<string, () => unknown>;
let failSave: boolean;
let ill: boolean; // an illness event covers today
let hold: Promise<void> | null;
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
	const ok = (body: unknown) => ({ ok: true, json: () => Promise.resolve(body) });
	if (url.startsWith('/api/check-in') && init?.method === 'PUT') {
		const body = JSON.parse(init.body as string) as Record<string, unknown>;
		puts.push(body);
		await hold;
		if (failSave) return { ok: false, status: 500 };
		stored = body;
		return ok({ date: today, updated_at: 'now', ...stored });
	}
	const key = Object.keys(routes).find((k) => url.startsWith(k));
	if (!key) throw new Error(`unexpected ${url}`);
	return ok(routes[key]());
});

beforeEach(() => {
	stored = { ...EMPTY };
	puts = [];
	failSave = false;
	ill = false;
	hold = null;
	routes = {
		'/api/readiness': () =>
			readiness(ill ? { score: 24, level: 'Very low' } : stored.energy === 1 ? { score: 41 } : {}),
		'/api/plan/weeks': () => week({ [today]: [workout(1, 'Easy run')] }),
		'/api/sports': () => [{ key: 'run', name: 'Run', family: 'run' }],
		'/api/check-in': () => ({ date: today, updated_at: null, ...stored }),
		'/api/weather': () => ({
			place: 'Warszawa',
			condition: 'Rain',
			temp_min: -2,
			temp_max: 3,
			rain_pct: 40,
			wind_kmh: 18.4
		})
	};
	vi.stubGlobal('fetch', fetchMock);
});

let mounted: object[] = [];
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
	fetchMock.mockClear();
});

const text = () => (document.body.textContent ?? '').replaceAll(' ', ' ').replace(/\s+/g, ' ');
const render = async () => {
	document.body.innerHTML = '';
	mounted.push(mount(Page, { target: document.body }));
	await vi.waitFor(() => {
		expect(document.querySelector('[aria-busy=true]')).toBeNull();
		expect(document.querySelector('textarea')).not.toBeNull();
	});
};
const group = (name: string) => document.querySelector(`[role=group][aria-label="${name}"]`)!;
const answer = (name: string, n: number) => {
	group(name).querySelectorAll('button')[n - 1].click();
	flushSync();
};
const picked = (name: string) =>
	group(name).querySelector('button[aria-pressed=true]')?.textContent?.trim() ?? null;
const note = () => document.querySelector('textarea')!;
const typeNote = (value: string) => {
	note().value = value;
	note().dispatchEvent(new Event('input', { bubbles: true }));
	note().dispatchEvent(new FocusEvent('blur'));
};

test('Open Today shows readiness, the run, the check-in and the weather', async () => {
	// spec: daily-briefing / Today screen / Open Today
	// manual: daily-briefing / Today screen / Phone (viewport width, task 12.2)
	await render();
	const t = text();
	const order = ['Readiness', 'Easy run', 'Weather', 'Soreness'].map((s) => t.indexOf(s));
	expect(order).toEqual([...order].sort((a, b) => a - b));
	expect(order[0]).toBeGreaterThan(-1);
	expect(t).toContain('79');
	// spec: readiness / Readiness gauge / Screen reader (the shared gauge on Today)
	expect(document.querySelector('[role=meter]')?.getAttribute('aria-valuetext')).toBe(
		'79 out of 100, Ready'
	);
	for (const part of ['HRV80', 'Sleep77', 'Load90', 'Resting HR100', 'Check-in–'])
		expect(t.replaceAll(' ', '')).toContain(part.replaceAll(' ', ''));
});

test('One part fails: the weather says so and the others work', async () => {
	// spec: daily-briefing / Today screen / One part fails
	routes['/api/weather'] = () => {
		throw new Error('down');
	};
	await render();
	await vi.waitFor(() => expect(text()).toContain('Weather unavailable'));
	expect(text()).toContain('Easy run');
	expect(text()).toContain('79');
});

test('a failed check-in load shows no form, so that nothing overwrites the day', async () => {
	// spec: daily-briefing / Today screen / One part fails (edge: the check-in)
	routes['/api/check-in'] = () => {
		throw new Error('down');
	};
	mounted.push(mount(Page, { target: document.body }));
	await vi.waitFor(() => expect(text()).toContain('Could not load the check-in'));
	expect(document.querySelector('textarea')).toBeNull();
});

test('Two workouts of today are both shown and open the current week', async () => {
	// spec: daily-briefing / Today's workouts / Two workouts
	routes['/api/plan/weeks'] = () =>
		week({ [today]: [workout(1, 'Easy run'), workout(2, 'Strength', { sport_key: 'gym' })] });
	await render();
	const tiles = [...document.querySelectorAll<HTMLAnchorElement>('a.activity-tile')];
	expect(tiles.map((a) => a.querySelector('strong')!.textContent?.trim())).toEqual([
		'Easy run',
		'Strength'
	]);
	expect(tiles[0].getAttribute('href')).toMatch(/planner\?week=\d{4}-\d\d-\d\d$/);
	expect(tiles[0].textContent).toContain('60');
});

test('Already done: the run is shown as done', async () => {
	// spec: daily-briefing / Today's workouts / Already done
	routes['/api/plan/weeks'] = () => week({ [today]: [workout(1, 'Easy run', { status: 'done' })] });
	await render();
	expect(document.querySelector('a.activity-tile')!.textContent).toContain('Done');
});

test('Rest day shows the next planned workout with its date', async () => {
	// spec: daily-briefing / Today's workouts / Rest day
	const date = addDays(today, 2);
	routes['/api/plan/weeks'] = () =>
		week({ [today]: [], [date]: [workout(3, 'Long run', { date })] });
	await render();
	expect(text()).toContain('Nothing planned');
	expect(text()).toContain('Long run');
	expect(text()).toContain(formatLocalDate(date, 0));
});

test('Forecast shows the town, both temperatures, rain and wind', async () => {
	// spec: daily-briefing / Today's weather / Forecast
	await render();
	for (const s of ['Warszawa', 'Rain', '-2° to 3°', '40%', '18 km/h']) expect(text()).toContain(s);
});

test('Weather icon beside the condition', async () => {
	// spec: daily-briefing / Today's weather / Weather icon
	const forecast = routes['/api/weather']() as object;
	routes['/api/weather'] = () => ({ ...forecast, condition: 'Partly cloudy' });
	await render();
	await vi.waitFor(() => expect(text()).toContain('Partly cloudy'));
	expect(document.querySelector('.condition [data-icon=partly]')).not.toBeNull();
});

test('Unknown condition is shown alone', async () => {
	// spec: daily-briefing / Today's weather / Unknown condition
	const forecast = routes['/api/weather']() as object;
	routes['/api/weather'] = () => ({ ...forecast, condition: 'Sandstorm' });
	await render();
	await vi.waitFor(() => expect(text()).toContain('Sandstorm'));
	expect(document.querySelector('.condition [data-icon]')).toBeNull();
});

test('every condition of domain/weather.py has an icon', () => {
	// spec: daily-briefing / Today's weather / Weather icon (all conditions)
	const texts = [...weatherSource.matchAll(/^\s+\(\d+, "([^"]+)"\),$/gm)].map((m) => m[1]);
	expect(texts).toHaveLength(10);
	expect(Object.keys(WEATHER_ICONS).sort()).toEqual([...texts].sort());
});

test('No place links to Settings', async () => {
	// spec: daily-briefing / Today's weather / No place
	routes['/api/weather'] = () => null;
	await render();
	await vi.waitFor(() => expect(document.querySelector('a[href$="/settings"]')).not.toBeNull());
});

test('Answer a question: saved at once and still picked after a reload', async () => {
	// spec: check-in / Check-in form / Answer a question
	await render();
	answer('Energy', 4);
	await vi.waitFor(() => expect(stored.energy).toBe(4));
	expect(puts).toEqual([{ ...EMPTY, energy: 4 }]);
	mounted.forEach((m) => void unmount(m));
	await render();
	expect(picked('Energy')).toBe('4');
});

test('alcohol of the day before', async () => {
	// spec: check-in / Check-in form / Alcohol yesterday
	await render();
	const group = document.querySelector('[aria-label="Alcohol yesterday"]')!;
	const buttons = [...group.querySelectorAll('button')];
	expect(buttons.map((b) => b.textContent.trim())).toEqual(['None', 'Some', 'A lot']);
	buttons[0].click();
	await vi.waitFor(() => expect(puts).toEqual([{ ...EMPTY, alcohol: 0 }]));
	buttons[2].click();
	await vi.waitFor(() => expect(puts.at(-1)).toEqual({ ...EMPTY, alcohol: 2 }));
});

test('Clear an answer by picking it again', async () => {
	// spec: check-in / Check-in form / Clear an answer
	stored.energy = 4;
	await render();
	answer('Energy', 4);
	await vi.waitFor(() => expect(stored.energy).toBeNull());
	expect(picked('Energy')).toBeNull();
});

test('Ends are named', async () => {
	// spec: check-in / Check-in form / Ends are named
	await render();
	const ends = (name: string) =>
		[...group(name).parentElement!.querySelectorAll('small')].map((s) => s.textContent);
	expect(ends('Soreness')).toEqual(['None', 'Severe']);
	expect(ends('Energy')).toEqual(['Empty', 'Full']);
	expect(ends('Stress')).toHaveLength(2);
	expect(ends('Mood')).toHaveLength(2);
});

test('the note is saved when the field is left, with every other field', async () => {
	// spec: check-in / Check-in form / Answer a question (the note is saved on blur)
	stored.mood = 2;
	await render();
	typeNote('Slept badly');
	await vi.waitFor(() => expect(puts).toEqual([{ ...EMPTY, mood: 2, note: 'Slept badly' }]));
});

test('quick answers are saved one at a time and the latest state wins', async () => {
	// spec: check-in / Check-in form / Answer a question (no overlapping saves)
	let release = () => {};
	hold = new Promise((r) => (release = r));
	await render();
	answer('Energy', 2);
	answer('Energy', 3);
	answer('Energy', 5);
	expect(puts).toHaveLength(1);
	release();
	await vi.waitFor(() => expect(puts).toHaveLength(2));
	expect(stored.energy).toBe(5);
});

test('the note is saved when the card goes away without a blur, only if unsaved', async () => {
	// spec: check-in / Check-in form / Answer a question (leaving the page keeps the note)
	await render();
	void unmount(mounted.pop()!);
	expect(puts).toEqual([]);
	await render();
	note().value = 'Sore legs';
	note().dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
	void unmount(mounted.pop()!);
	await vi.waitFor(() => expect(puts).toEqual([{ ...EMPTY, note: 'Sore legs' }]));
});

test('leaving while a save is on its way still sends the note typed since', async () => {
	// spec: check-in / Check-in form / Answer a question (leaving the page keeps the note)
	let release = () => {};
	hold = new Promise((r) => (release = r));
	await render();
	answer('Energy', 2);
	note().value = 'Ból łydki';
	note().dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
	void unmount(mounted.pop()!);
	expect(puts).toHaveLength(1);
	release();
	await vi.waitFor(() => expect(stored).toEqual({ ...EMPTY, energy: 2, note: 'Ból łydki' }));
});

test('Save fails: it says so and shows the last saved answer, keeping the note', async () => {
	// spec: check-in / Check-in form / Save fails
	stored.energy = 2;
	await render();
	failSave = true;
	answer('Energy', 5);
	await vi.waitFor(() => expect(text()).toContain('Could not save'));
	expect(picked('Energy')).toBe('2');
	typeNote('keep me');
	await vi.waitFor(() => expect(puts).toHaveLength(2));
	await vi.waitFor(() => expect(text()).toContain('Could not save'));
	expect(note().value).toBe('keep me');
});

test('Report illness: an illness event lowers readiness on the next open', async () => {
	// spec: check-in / Check-in updates readiness / Report illness
	await render();
	expect(text()).toContain('79');
	expect(document.querySelector('input[role=switch]')).toBeNull();
	mounted.forEach((m) => void unmount(m));
	ill = true;
	await render();
	await vi.waitFor(() => expect(text()).toContain('Very low'));
	expect(text()).toContain('24');
});

test('Answer changes the score: readiness drops without a reload', async () => {
	// spec: check-in / Check-in updates readiness / Answer changes the score
	await render();
	expect(text()).toContain('79');
	answer('Energy', 1);
	answer('Soreness', 5);
	answer('Stress', 5);
	answer('Mood', 1);
	await vi.waitFor(() => expect(text()).toContain('41'));
	expect(text()).not.toContain('79');
});

test.each([
	['/api/readiness', 'Readiness unavailable', 'Easy run'],
	['/api/plan/weeks', 'Training unavailable', '79']
])('One part fails: %s alone', async (url, message, other) => {
	// spec: daily-briefing / Today screen / One part fails
	routes[url] = () => {
		throw new Error('down');
	};
	await render();
	await vi.waitFor(() => expect(text()).toContain(message));
	expect(text()).toContain(other);
	expect(text()).toContain('Warszawa');
});

test('a new day gets an empty form, and saves still under way stay on the old day', async () => {
	// spec: check-in / Daily check-in record / Save and read (edge: a screen left open overnight)
	vi.useFakeTimers({ toFake: ['Date'] });
	try {
		vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
		let release = () => {};
		hold = new Promise((r) => (release = r));
		await render();
		answer('Energy', 2);
		typeNote('late'); // left the field while the first save runs
		vi.setSystemTime(new Date(2027, 0, 1, 0, 1));
		stored = { ...EMPTY };
		window.dispatchEvent(new Event('focus'));
		await vi.waitFor(() =>
			expect(fetchMock.mock.calls.some(([u]) => u === '/api/check-in/2027-01-01')).toBe(true)
		);
		release();
		await vi.waitFor(() => expect(puts).toHaveLength(2));
		expect(puts[1]).toEqual({ ...EMPTY, energy: 2, note: 'late' });
		const saved = fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT');
		expect(saved.map(([u]) => u)).toEqual(Array(2).fill('/api/check-in/2026-12-31'));
	} finally {
		vi.useRealTimers();
	}
});

test('a return reloads the check-in, but not over an unsaved note', async () => {
	// spec: check-in / Daily check-in record / Save and read (edge: saved on another device)
	await render();
	stored = { ...EMPTY, energy: 4 };
	window.dispatchEvent(new Event('focus'));
	await vi.waitFor(() => expect(picked('Energy')).toBe('4'));

	note().value = 'still typing';
	note().dispatchEvent(new Event('input', { bubbles: true }));
	stored = { ...EMPTY, energy: 1 };
	const weather = () => fetchMock.mock.calls.filter(([u]) => u === '/api/weather').length;
	const before = weather();
	window.dispatchEvent(new Event('focus'));
	await vi.waitFor(() => expect(weather()).toBe(before + 1)); // the return was handled
	await new Promise((r) => setTimeout(r));
	expect(picked('Energy')).toBe('4');
	expect(note().value).toBe('still typing');
});

test('the four check-in scales share one layout', () => {
	// spec: app-shell / Reference devices / Phone upright
	// a narrow card puts every label above its scale, and the 1-5 toggle never wraps
	expect(checkInSource).toContain('@container (max-width: 25rem)');
	expect(checkInSource).toContain('minmax(0, 4rem) max-content minmax(0, 4rem)');
});
