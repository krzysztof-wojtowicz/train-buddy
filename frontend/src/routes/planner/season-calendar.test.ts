import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import SeasonCalendar from '#lib/SeasonCalendar.svelte';
import type { Season, SeasonEvent, SeasonWeek } from '#lib/api.js';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<unknown>>(() =>
	Promise.resolve({ ok: true, status: 204, json: () => Promise.resolve({}) })
);
const onchanged = vi.fn();
const onpickweek = vi.fn();
const onevent = vi.fn();
let m: object | undefined;
const body = () =>
	JSON.parse(fetchMock.mock.calls[0][1]!.body as string) as Record<string, unknown>;

const addDays = (iso: string, n: number) =>
	new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const weeks = (first: string, n: number): SeasonWeek[] =>
	Array.from({ length: n }, (_, i) => ({
		week_start: addDays(first, i * 7),
		number: i + 1,
		plan: null,
		planned_load: 0,
		done: null,
		ctl: null
	}));
const ev = (o: Partial<SeasonEvent>): SeasonEvent => ({
	id: 1,
	type: 'trip',
	name: 'Trip',
	start_date: '2027-06-21',
	end_date: '2027-06-27',
	priority: null,
	note: '',
	...o
});
const show = (year: number, today: string, s: Partial<Season> = {}) => {
	const first = year === 2026 ? '2025-12-29' : '2027-01-04';
	const season = { year, weeks: weeks(first, year === 2026 ? 53 : 52), events: [], ...s };
	m = mount(SeasonCalendar as never, {
		target: document.body,
		props: { year, today, season, onchanged, onpickweek, onevent }
	});
	flushSync();
};
const tick = async () => {
	for (let i = 0; i < 20; i++) await Promise.resolve();
	flushSync();
};
const cell = (day: string) => document.querySelector<HTMLButtonElement>(`[data-day="${day}"]`)!;
const text = () => document.body.textContent.replace(/\s/g, ' ');
const fire = (el: EventTarget, type: string) =>
	el.dispatchEvent(new Event(type, { bubbles: true }));
const type = (el: HTMLInputElement, v: string) => {
	el.value = v;
	fire(el, 'input');
};
const key = (el: Element, k: string) =>
	el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
const edit = (label: string) => {
	document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click();
	flushSync();
	return document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
};

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
	if (m) void unmount(m);
	m = undefined;
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	[fetchMock, onchanged, onpickweek, onevent].forEach((f) => f.mockClear());
});

test('spec: season-plan / Opens on the current year', () => {
	show(2026, '2026-12-23');
	expect(document.querySelectorAll('[data-week]').length).toBe(53);
	const cur = document.querySelectorAll('[data-week].current');
	expect(cur.length).toBe(1);
	expect(cur[0].getAttribute('data-week')).toBe('2026-12-21');
	expect(cur[0].textContent).toContain('52');
	expect(cell('2026-12-23').getAttribute('aria-current')).toBe('date');
	expect(cell('2026-12-22').hasAttribute('aria-current')).toBe(false);
});

test('spec: season-plan / Past week stats', () => {
	const w = weeks('2025-12-29', 53);
	w[49] = { ...w[49], done: { moving_time_s: 33000, distance_m: 1, load: 410 }, ctl: 52.4 };
	m = mount(SeasonCalendar as never, {
		target: document.body,
		props: {
			year: 2026,
			today: '2026-12-23',
			season: { year: 2026, weeks: w, events: [] },
			onchanged,
			onpickweek,
			onevent
		}
	});
	flushSync();
	const row = document.querySelector('[data-week="2026-12-07"]')!.textContent.replace(/\s/g, ' ');
	expect(row).toContain('9 h 10 min');
	expect(row).toContain('410');
	expect(row).toContain('52');
	expect(row).not.toContain('52.4');
});

test('spec: season-plan / Race over a trip', () => {
	const trip = ev({ id: 1, name: 'Trip name' });
	const race = ev({
		id: 2,
		type: 'race',
		priority: 'B',
		name: 'Race name',
		start_date: '2027-06-26',
		end_date: '2027-06-27'
	});
	show(2027, '2027-01-10', { events: [trip, race] });
	const bg = (d: string) => cell(d).getAttribute('style')!;
	expect(bg('2027-06-21')).toContain('var(--event-trip)');
	expect(bg('2027-06-25')).toContain('var(--event-trip)');
	expect(bg('2027-06-26')).toContain('var(--event-race-b)');
	expect(bg('2027-06-27')).toContain('var(--event-race-b)');
	expect(bg('2027-06-28') ?? '').not.toContain('--event');
	expect(bg('2027-06-21')).toContain('color: var(--bg)');
	expect(document.querySelector('[data-week="2027-06-21"]')!.textContent).toContain(
		'Trip name, Race name'
	);
});

test('spec: season-plan / Create by dragging', () => {
	show(2027, '2027-01-10');
	vi.spyOn(document, 'elementFromPoint').mockReturnValue(cell('2027-08-08'));
	fire(cell('2027-08-02'), 'pointerdown');
	fire(window, 'pointermove');
	fire(window, 'pointerup');
	expect(onevent).toHaveBeenCalledWith({ from: '2027-08-02', to: '2027-08-08' });
});

test('spec: season-plan / Create on one day', () => {
	show(2027, '2027-01-10');
	vi.spyOn(document, 'elementFromPoint').mockReturnValue(cell('2027-09-05'));
	fire(cell('2027-09-05'), 'pointerdown');
	fire(window, 'pointerup');
	expect(onevent).toHaveBeenCalledWith({ from: '2027-09-05', to: '2027-09-05' });
});

test('spec: season-plan / Edit and delete: a colored cell opens its top event', () => {
	const trip = ev({ name: 'Bieszczady' });
	show(2027, '2027-01-10', { events: [trip] });
	fire(cell('2027-06-22'), 'pointerdown');
	fire(window, 'pointerup');
	expect(onevent).toHaveBeenCalledWith(trip);
});

test('a cancelled drag (pointercancel) opens nothing', () => {
	show(2027, '2027-01-10');
	fire(cell('2027-09-05'), 'pointerdown');
	fire(window, 'pointercancel');
	expect(onevent).not.toHaveBeenCalled();
});

test('spec: season-plan / Edit the focus', async () => {
	show(2027, '2027-01-10');
	const input = edit('Focus week 23');
	type(input, 'base');
	key(input, 'Enter');
	await tick();
	expect(fetchMock.mock.calls[0][0]).toBe('/api/season/weeks/2027-06-07');
	expect(fetchMock.mock.calls[0][1]!.method).toBe('PUT');
	expect(body()).toEqual({
		focus: 'base',
		target_time_s: null,
		note: ''
	});
	expect(onchanged).toHaveBeenCalled();
	expect(document.querySelector('input')).toBeNull();
	expect(document.querySelector('[data-week="2027-06-07"]')!.textContent).toContain('base');
});

test('spec: season-plan / Cancel an edit', async () => {
	const w = weeks('2027-01-04', 52);
	w[22].plan = { focus: '', target_time_s: null, note: 'old' };
	show(2027, '2027-01-10', { weeks: w });
	const input = edit('Note week 23');
	type(input, 'new');
	key(input, 'Escape');
	input.dispatchEvent(new Event('blur'));
	await tick();
	expect(fetchMock).not.toHaveBeenCalled();
	expect(document.querySelector('[data-week="2027-06-07"]')!.textContent).toContain('old');
});

test('leaving the field saves it', async () => {
	show(2027, '2027-01-10');
	const input = edit('Note week 1');
	type(input, 'x');
	input.dispatchEvent(new Event('blur'));
	await tick();
	expect(fetchMock).toHaveBeenCalledOnce();
});

test('spec: season-plan / target entered as 1.5 h saved as 5400 s', async () => {
	show(2027, '2027-01-10');
	const input = edit('Target week 23');
	type(input, '1.5');
	key(input, 'Enter');
	await tick();
	expect(body().target_time_s).toBe(5400);
	expect(text()).toContain('1.5 h');
});

test('an invalid target is dropped without a request', async () => {
	show(2027, '2027-01-10');
	const input = edit('Target week 23');
	type(input, 'abc');
	key(input, 'Enter');
	await tick();
	expect(fetchMock).not.toHaveBeenCalled();
});

test('spec: season-plan / Open a week', () => {
	show(2027, '2027-01-10');
	document.querySelector<HTMLButtonElement>('[aria-label="Open week 26"]')!.click();
	expect(onpickweek).toHaveBeenCalledWith('2027-06-28');
});

test('dragging backwards yields an ordered range', () => {
	show(2027, '2027-01-10');
	vi.spyOn(document, 'elementFromPoint').mockReturnValue(cell('2027-08-02'));
	fire(cell('2027-08-08'), 'pointerdown');
	fire(window, 'pointermove');
	fire(window, 'pointerup');
	expect(onevent).toHaveBeenCalledWith({ from: '2027-08-02', to: '2027-08-08' });
});

test('Escape mid-drag opens nothing and clears the selection', () => {
	show(2027, '2027-01-10');
	vi.spyOn(document, 'elementFromPoint').mockReturnValue(cell('2027-08-08'));
	fire(cell('2027-08-02'), 'pointerdown');
	fire(window, 'pointermove');
	flushSync();
	expect(document.querySelectorAll('.day.sel').length).toBe(7);
	key(document.body, 'Escape');
	fire(window, 'pointerup');
	flushSync();
	expect(onevent).not.toHaveBeenCalled();
	expect(document.querySelectorAll('.day.sel').length).toBe(0);
});

test('clearing the target saves null', async () => {
	const w = weeks('2027-01-04', 52);
	w[22].plan = { focus: '', target_time_s: 5400, note: '' };
	show(2027, '2027-01-10', { weeks: w });
	const input = edit('Target week 23');
	type(input, '');
	key(input, 'Enter');
	await tick();
	expect(body().target_time_s).toBeNull();
});

test('spec: season-plan / keyboard activation of a day cell opens the dialog', () => {
	const trip = ev({ name: 'Bieszczady' });
	show(2027, '2027-01-10', { events: [trip] });
	cell('2027-06-22').click(); // detail 0, as Enter or Space
	expect(onevent).toHaveBeenCalledWith(trip);
	cell('2027-09-05').click();
	expect(onevent).toHaveBeenLastCalledWith({ from: '2027-09-05', to: '2027-09-05' });
	expect(cell('2027-06-22').getAttribute('aria-label')).toBe('2027-06-22 Bieszczady');
});

test('an invalid target shows a message', async () => {
	show(2027, '2027-01-10');
	const input = edit('Target week 23');
	type(input, '0');
	key(input, 'Enter');
	await tick();
	expect(text()).toContain('in hours');
	expect(fetchMock).not.toHaveBeenCalled();
});
