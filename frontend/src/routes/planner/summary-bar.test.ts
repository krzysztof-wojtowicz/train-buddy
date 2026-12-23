import { afterEach, expect, test } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import SummaryBar from '#lib/SummaryBar.svelte';
import type { SeasonEvent, SeasonSummary as Summary } from '#lib/api.js';

let m: object | undefined;
const race = (o: Partial<SeasonEvent>): SeasonEvent => ({
	id: 1,
	type: 'race',
	name: 'Race',
	start_date: '2027-06-12',
	end_date: '2027-06-12',
	priority: 'C',
	note: '',
	...o
});
const base: Summary = {
	next_race: null,
	next_a_race: null,
	fitness: { ctl: 52.4, tsb: -6.1, ctl_change: 4.4, tsb_change: -8.4 },
	week: { planned_load: 300, done_load: 120 },
	completion_pct: 90,
	upcoming: []
};
const show = (o: Partial<Summary>, today = '2027-06-07') => {
	m = mount(SummaryBar as never, {
		target: document.body,
		props: { summary: { ...base, ...o }, today }
	});
	flushSync();
};
const text = () => document.body.textContent.replace(/\s+/g, ' ');
afterEach(() => {
	if (m) void unmount(m);
	m = undefined;
	document.body.innerHTML = '';
});

test('Next races', () => {
	// spec: season-plan / Season summary / Next races
	show({
		next_race: race({ name: 'Cup C' }),
		next_a_race: race({ id: 2, name: 'Cup A', priority: 'A', start_date: '2027-06-25' })
	});
	expect(text()).toContain('C race Cup C 5 days');
	expect(text()).toContain('A race Cup A 18 days');
});

test('Race today', () => {
	// spec: season-plan / Season summary / Race today
	show({ next_race: race({ start_date: '2027-06-07' }) });
	expect(text()).toContain('Today');
	expect(text()).not.toContain('0 days');
});

test('No races ahead', () => {
	// spec: season-plan / Season summary / No races ahead
	show({});
	expect(text()).toContain('No race planned');
	expect(text()).not.toContain('Add a race');
	expect(document.querySelector('button')).toBeNull();
});

test('Summary items are badge widgets', () => {
	// spec: season-plan / Season summary (badge widgets)
	show({});
	expect(document.querySelectorAll('.badge').length).toBeGreaterThanOrEqual(3);
});

test('Fitness change', () => {
	// spec: season-plan / Season summary / Fitness change
	show({});
	expect(text()).toContain('Fitness 52 +4');
	expect(text()).toContain('Form -6 -8');
	expect(text()).not.toContain('(');
	const c = [...document.querySelectorAll('.change')];
	expect(c[0].classList.contains('up')).toBe(true);
	expect(c[1].classList.contains('down')).toBe(true);
	expect(c[0].getAttribute('title')).toBe('vs 28 days ago');
});

test('Completion is shown only when there was a plan', () => {
	// spec: season-plan / Season summary (plan completion)
	show({ completion_pct: null });
	expect(text()).not.toContain('Completion');
	document.body.innerHTML = '';
	show({ completion_pct: 90 });
	expect(text()).toContain('Completion 90%');
});

test('One race that is also the next A race is listed once', () => {
	// spec: season-plan / Season summary (next A race when different)
	const a = race({ name: 'Cup A', priority: 'A', start_date: '2027-06-25' });
	show({ next_race: a, next_a_race: a });
	expect(text().match(/Cup A/g)).toHaveLength(1);
	expect(text()).not.toContain('Add a race');
});
