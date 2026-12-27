import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import EventLane from '#lib/EventLane.svelte';
import WeekRow from '#lib/WeekRow.svelte';
import { planWeek } from '#lib/weekfix.js';
import type { SeasonEvent } from '#lib/api.js';

const onevent = vi.fn();
let m: object | undefined;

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
const lane = (events: SeasonEvent[] = [], monday = '2027-06-21') => {
	m = mount(EventLane as never, { target: document.body, props: { monday, events, onevent } });
	flushSync();
};
const row = (events: SeasonEvent[], monday = '2026-12-21') => {
	m = mount(WeekRow as never, {
		target: document.body,
		props: {
			week: planWeek(monday),
			active: false,
			current: monday,
			today: monday,
			family: () => 'run',
			onactivate: vi.fn(),
			onopen: vi.fn(),
			onadd: vi.fn(),
			events,
			onevent
		}
	});
	flushSync();
};
const cell = (d: string) => document.querySelector<HTMLElement>(`.cell[data-day="${d}"]`)!;
const fire = (el: EventTarget, type: string) =>
	el.dispatchEvent(new Event(type, { bubbles: true }));
const ribbonEls = () => [...document.querySelectorAll<HTMLElement>('.ribbon')];

afterEach(() => {
	if (m) void unmount(m);
	m = undefined;
	document.body.innerHTML = '';
	vi.restoreAllMocks();
	vi.clearAllMocks();
});

test('spec: planner / Adding and editing events / Create by dragging', () => {
	lane();
	vi.spyOn(document, 'elementFromPoint').mockReturnValue(cell('2027-06-23'));
	fire(cell('2027-06-21'), 'pointerdown');
	fire(window, 'pointermove');
	fire(window, 'pointerup');
	expect(onevent).toHaveBeenCalledWith({ from: '2027-06-21', to: '2027-06-23' });
});

test('a drag outside the week keeps the last day inside it', () => {
	lane();
	const other = document.createElement('button');
	other.dataset.day = '2027-06-30';
	document.body.append(other);
	vi.spyOn(document, 'elementFromPoint').mockReturnValue(other);
	fire(cell('2027-06-22'), 'pointerdown');
	fire(window, 'pointermove');
	fire(window, 'pointerup');
	expect(onevent).toHaveBeenCalledWith({ from: '2027-06-22', to: '2027-06-22' });
});

test('spec: planner / Adding and editing events / Create on one day', () => {
	lane();
	fire(cell('2027-06-26'), 'pointerdown');
	fire(window, 'pointerup');
	expect(onevent).toHaveBeenCalledWith({ from: '2027-06-26', to: '2027-06-26' });
});

test('spec: planner / Adding and editing events / Edit and delete (pressing a ribbon opens its event)', () => {
	const trip = ev({ name: 'Bieszczady' });
	lane([trip]);
	ribbonEls()[0].click();
	expect(onevent).toHaveBeenCalledWith(trip);
});

test('spec: planner / Event ribbons / Race over a trip', () => {
	lane([
		ev({ id: 1 }),
		ev({
			id: 2,
			type: 'race',
			priority: 'B',
			name: 'Dycha',
			start_date: '2027-06-27',
			end_date: '2027-06-27'
		})
	]);
	const r = ribbonEls();
	// one line: the longer trip first, the shorter race drawn after it, on top
	expect(r.map((e) => e.textContent.trim())).toEqual(['Trip', 'B · Dycha']);
	expect(r[1].style.gridColumn).toBe('7 / 8');
	expect(r[1].style.background).toContain('--event-race-b');
	expect(r[0].style.gridColumn).toBe('1 / 8');
});

test('spec: planner / Ribbon layout / Overlapping events share a line', () => {
	lane([
		ev({ id: 1, name: 'A' }),
		ev({ id: 2, name: 'B', start_date: '2027-06-22', end_date: '2027-06-25' }),
		ev({ id: 3, name: 'C', start_date: '2027-06-23', end_date: '2027-06-23' })
	]);
	// a single line: ribbons carry no row of their own, in order longest first
	expect(ribbonEls().map((e) => [e.textContent.trim(), e.style.gridRow])).toEqual([
		['A', ''],
		['B', ''],
		['C', '']
	]);
});

test('spec: planner / Adding and editing events / Create on a phone', () => {
	row([]);
	document.querySelector<HTMLElement>('button[aria-label="Thu 24 Dec"]')!.click();
	expect(onevent).toHaveBeenCalledWith({ from: '2026-12-24', to: '2026-12-24' });
});

test('spec: planner / Ribbon layout / Phone ribbon (the name only on the first covered day of the week)', () => {
	row([ev({ name: 'Livigno', start_date: '2026-12-16', end_date: '2026-12-23' })]);
	const names = [...document.querySelectorAll('.rname')];
	expect(names).toHaveLength(1);
	expect(names[0].closest('section')!.dataset.date).toBe('2026-12-21');
	const bars = [...document.querySelectorAll('section.day')].map(
		(d) => d.querySelectorAll('.bar').length
	);
	expect(bars).toEqual([1, 1, 1, 0, 0, 0, 0]);
});

test('a backwards drag is normalised, and a cancel creates nothing', () => {
	lane();
	vi.spyOn(document, 'elementFromPoint').mockReturnValue(cell('2027-06-22'));
	fire(cell('2027-06-24'), 'pointerdown');
	fire(window, 'pointermove');
	fire(window, 'pointerup');
	expect(onevent).toHaveBeenCalledWith({ from: '2027-06-22', to: '2027-06-24' });
	onevent.mockClear();
	fire(cell('2027-06-24'), 'pointerdown');
	fire(window, 'pointercancel');
	expect(onevent).not.toHaveBeenCalled();
});

test('a keyboard click on a cell adds a one-day event, a pointer click does not double fire', () => {
	lane();
	cell('2027-06-23').click();
	expect(onevent).toHaveBeenCalledWith({ from: '2027-06-23', to: '2027-06-23' });
	onevent.mockClear();
	cell('2027-06-23').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
	expect(onevent).not.toHaveBeenCalled();
});

test('phone: pressing the ribbon name opens the event; no ribbons means no bars', () => {
	const trip = ev({ start_date: '2026-12-22', end_date: '2026-12-23' });
	row([trip]);
	document.querySelector<HTMLElement>('.rname')!.click();
	expect(onevent).toHaveBeenCalledWith(trip);
	void unmount(m!);
	document.body.innerHTML = '';
	row([]);
	expect(document.querySelectorAll('.bars .bar, .rname')).toHaveLength(0);
});

test('spec: planner / Compact weeks / Empty event lane (a placeholder bar and no hint text)', () => {
	lane();
	expect(document.querySelectorAll('.cell.free')).toHaveLength(7);
	expect(document.body.textContent).not.toContain('Click or drag');
});

test('spec: planner / Ribbon layout / Placeholder on days without an event', () => {
	lane([ev({ start_date: '2027-06-22', end_date: '2027-06-23' })]);
	const free = [...document.querySelectorAll('.cell')].map((c) => c.classList.contains('free'));
	expect(free).toEqual([true, false, false, true, true, true, true]);
});

test('spec: planner / Ribbon layout / Range outline', () => {
	lane();
	vi.spyOn(document, 'elementFromPoint').mockReturnValue(cell('2027-06-23'));
	fire(cell('2027-06-21'), 'pointerdown');
	fire(window, 'pointermove');
	flushSync();
	const r = document.querySelectorAll<HTMLElement>('.range');
	expect(r).toHaveLength(1);
	expect(r[0].style.gridColumn).toBe('1 / 4');
	fire(window, 'pointerup');
	flushSync();
	expect(document.querySelector('.range')).toBeNull();
});

const rect = (el: Element) =>
	vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 700 } as DOMRect);

test('spec: planner / Adding and editing events / Create over an existing event', () => {
	lane([ev({})]);
	rect(document.querySelector('.lane')!);
	vi.spyOn(document, 'elementFromPoint').mockReturnValue(ribbonEls()[0]);
	ribbonEls()[0].dispatchEvent(
		Object.assign(new Event('pointerdown', { bubbles: true }), { clientX: 50 })
	);
	fire(window, 'pointermove');
	fire(window, 'pointermove');
	window.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: 350 }));
	fire(window, 'pointerup');
	ribbonEls()[0].click();
	expect(onevent).toHaveBeenCalledOnce();
	expect(onevent).toHaveBeenCalledWith({ from: '2027-06-21', to: '2027-06-24' });
});

test('spec: planner / Adding and editing events / Press a ribbon without moving edits it', () => {
	const trip = ev({});
	lane([trip]);
	rect(document.querySelector('.lane')!);
	ribbonEls()[0].dispatchEvent(
		Object.assign(new Event('pointerdown', { bubbles: true }), { clientX: 50 })
	);
	fire(window, 'pointerup');
	ribbonEls()[0].click();
	expect(onevent).toHaveBeenCalledOnce();
	expect(onevent).toHaveBeenCalledWith(trip);
});
