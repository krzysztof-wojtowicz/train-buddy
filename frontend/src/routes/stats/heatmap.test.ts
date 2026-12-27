import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

import Page from './+page.svelte';

const day = (date: string, min: number) => ({ date, moving_time_s: min * 60 });

let days: ReturnType<typeof day>[] = [];
let sessions = 1;
let dailyFails = false;
const fetchMock = vi.fn((url: string) => {
	if (url.startsWith('/api/load/daily'))
		return Promise.resolve({ ok: !dailyFails, json: () => Promise.resolve(days) });
	if (url.startsWith('/api/stats/days'))
		return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
	const week = {
		week_start: '2026-12-21',
		moving_time_s: sessions * 3600,
		sessions,
		distance_m: null,
		ascent_m: null,
		load: 0,
		feel: null,
		rpe: null,
		groups: [],
		plan: null
	};
	return Promise.resolve({ ok: true, json: () => Promise.resolve([week]) });
});
let m: object;
beforeEach(() => {
	// Wednesday 23 Dec 2026
	vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 12) });
	days = [day('2026-12-16', 80), day('2026-12-22', 100)];
	sessions = 1;
	dailyFails = false;
	fetchMock.mockClear();
	vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
	void unmount(m);
	document.body.innerHTML = '';
	vi.useRealTimers();
	vi.unstubAllGlobals();
});
const render = async () => {
	m = mount(Page, { target: document.body });
	flushSync();
	await vi.waitFor(() =>
		expect(document.querySelector('.heatmap a, [role="alert"]')).not.toBeNull()
	);
};
const urls = (p: string) => fetchMock.mock.calls.map((c) => c[0]).filter((u) => u.startsWith(p));
const weeks = () => [...document.querySelectorAll<HTMLAnchorElement>('.heatmap a')];
const square = (date: string) =>
	document.querySelector<HTMLElement>(`.heatmap [data-date="${date}"]`)!;
const summary = () => document.querySelector('.summary')!.textContent.replaceAll('\u00a0', ' ');

test('the heatmap ignores the range', async () => {
	// spec: stats / Training heatmap / Independent of the range
	await render();
	expect(urls('/api/load/daily')).toEqual(['/api/load/daily?start=2025-12-22&end=2026-12-23']);
	[...document.querySelectorAll<HTMLElement>('[aria-label="Range"] button')]
		.find((b) => b.textContent === '90 days')!
		.click();
	await vi.waitFor(() => expect(urls('/api/stats/weeks')).toHaveLength(2));
	expect(weeks()).toHaveLength(53);
	expect(urls('/api/load/daily')).toHaveLength(1);
});

test('the current week ends today', async () => {
	// spec: stats / Training heatmap / Current week
	await render();
	const last = [...weeks().at(-1)!.querySelectorAll<HTMLElement>('[data-date]')];
	expect(last.map((s) => s.dataset.date)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23']);
});

test('a square counts the total moving time of its day', async () => {
	// spec: stats / Training heatmap / Several activities on a day
	// the daily series already sums the activities of a day (training-load / Moving time per day)
	await render();
	expect(square('2026-12-22').dataset.level).toBe('3');
	square('2026-12-22').dispatchEvent(new PointerEvent('pointerenter'));
	flushSync();
	expect(summary()).toContain('1 h 40 min');
});

test('hovering a square shows its date and time instead of the totals', async () => {
	// spec: stats / Heatmap details and links / Hover a day
	await render();
	expect(summary()).toContain('2 active days');
	expect(summary()).toContain('3 h 0 min');
	square('2026-12-16').dispatchEvent(new PointerEvent('pointerenter'));
	flushSync();
	expect(summary()).toContain('Wed 16 Dec');
	expect(summary()).toContain('1 h 20 min');
	expect(summary()).not.toContain('active');
});

test('each week is one named link to the Planner', async () => {
	// spec: stats / Heatmap details and links / Open a week from the heatmap
	await render();
	const link = square('2026-12-16').closest('a')!;
	expect(link.getAttribute('href')).toBe('/planner?week=2026-12-14');
	expect(link.getAttribute('aria-label')).toBe('Week of 14 Dec, 1 h 20 min');
});

test('a failed daily series leaves the other sections working', async () => {
	// spec: stats / Heatmap on narrow screens / Heatmap unavailable
	dailyFails = true;
	await render();
	expect(document.body.textContent).toContain('Could not load training days');
	await vi.waitFor(() => expect(document.querySelector('.table a')).not.toBeNull());
});

test('an empty range keeps the heatmap', async () => {
	// spec: stats / Stats loading and empty states / Empty range
	sessions = 0;
	await render();
	await vi.waitFor(() => expect(document.body.textContent).toContain('No training in this range'));
	expect(weeks()).toHaveLength(53);
});

test.each([
	['Monday just after midnight', new Date(2026, 11, 28, 0, 30), '2025-12-29', '2026-12-28', 1],
	['Sunday late at night', new Date(2026, 11, 27, 23, 30), '2025-12-22', '2026-12-27', 7],
	['Monday after the DST change', new Date(2026, 2, 30, 0, 30), '2025-03-31', '2026-03-30', 1]
])('53 weeks end with the local day: %s', async (_, now, start, end, inLast) => {
	// spec: stats / Training heatmap / Current week
	vi.setSystemTime(now);
	await render();
	expect(urls('/api/load/daily')).toEqual([`/api/load/daily?start=${start}&end=${end}`]);
	expect(weeks()).toHaveLength(53);
	expect(weeks().at(-1)!.querySelectorAll('[data-date]')).toHaveLength(inLast);
});

test('months, weekdays and the key are labelled', async () => {
	// spec: stats / Training heatmap (month labels, weekday labels and a Less to More key)
	await render();
	const months = [...document.querySelectorAll('.heatmap .month')].map((e) => e.textContent);
	expect(months.filter(Boolean).join(' ')).toBe('Jan Feb Mar Apr May Jun Jul Aug Sept Oct Nov Dec');
	expect(document.querySelector('.heatmap .days')!.textContent).toMatch(/Mon.*Wed.*Fri/);
	const key = document.querySelector('.heatmap .key')!;
	expect(key.textContent).toMatch(/Less.*More/s);
	expect([...key.querySelectorAll('.square')].map((e) => e.classList[1])).toEqual([
		'l0',
		'l1',
		'l2',
		'l3',
		'l4'
	]);
});

test('an empty day reads zero and leaving the grid brings the totals back', async () => {
	// spec: stats / Heatmap details and links / Hover a day
	days = [day('2026-12-16', 80)];
	await render();
	square('2026-12-15').dispatchEvent(new PointerEvent('pointerenter'));
	flushSync();
	expect(summary()).toContain('Tue 15 Dec · 0 s');
	document.querySelector('.heatmap .grid')!.dispatchEvent(new PointerEvent('pointerleave'));
	flushSync();
	expect(summary().trim()).toBe('1 active day · 1 h 20 min');
});

test('a scrolling heatmap starts at the newest week', async () => {
	// spec: stats / Heatmap on narrow screens (scrolls inside its card, starting at the current week)
	const width = vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(800);
	const set = vi.spyOn(Element.prototype, 'scrollLeft', 'set');
	await render();
	await vi.waitFor(() => expect(set).toHaveBeenCalledWith(800));
	width.mockRestore();
	set.mockRestore();
});

test('only the numbers of the totals line are monospaced', async () => {
	// spec: app-shell / Typography / Numbers align in columns
	await render();
	const line = document.querySelector('.summary')!;
	expect(line.classList.contains('num')).toBe(false);
	expect([...line.querySelectorAll('.num')].map((n) => n.textContent)).toEqual(['2', '3', '0']);
});

test('a finger passing over a square leaves the totals', async () => {
	// spec: app-shell / No hover effects on touch screens / Scroll over cards (hover handlers)
	await render();
	const totals = summary();
	square('2026-12-16').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
	flushSync();
	expect(summary()).toBe(totals);
});

test('drag over the heatmap', async () => {
	// spec: stats / Volume and heatmap under a finger / Drag over the heatmap
	await render();
	const totals = summary();
	const finger = (el: Element, type: string) => {
		el.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', bubbles: true }));
		flushSync();
	};
	const under = vi.spyOn(document, 'elementFromPoint');
	under.mockReturnValue(square('2026-12-16'));
	finger(square('2026-12-16'), 'pointerdown');
	expect(summary()).toContain('Wed 16 Dec');
	under.mockReturnValue(square('2026-12-22'));
	finger(square('2026-12-16'), 'pointermove'); // touch events stay on the first square
	expect(summary()).toContain('Tue 22 Dec');
	finger(square('2026-12-16'), 'pointerup');
	expect(summary()).toContain('Tue 22 Dec');
	finger(document.body, 'pointerdown');
	expect(summary()).toBe(totals);
	under.mockRestore();
});
