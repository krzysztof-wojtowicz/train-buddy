import { afterEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import SeasonSummary from '#lib/SeasonSummary.svelte';
import type { SeasonEvent, SeasonSummary as Summary } from '#lib/api.js';

let m: object | undefined;
const onadd = vi.fn();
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
	m = mount(SeasonSummary as never, {
		target: document.body,
		props: { summary: { ...base, ...o }, today, onadd }
	});
	flushSync();
};
const text = () => document.body.textContent.replace(/\s+/g, ' ');
afterEach(() => {
	if (m) void unmount(m);
	m = undefined;
	document.body.innerHTML = '';
	onadd.mockClear();
});

test('Next races', () => {
	/** spec: season-plan / Season summary / Next races */
	show({
		next_race: race({ name: 'Cup C' }),
		next_a_race: race({ id: 2, name: 'Cup A', priority: 'A', start_date: '2027-06-25' })
	});
	expect(text()).toContain('Cup C');
	expect(text()).toContain('5 days');
	expect(text()).toContain('Cup A');
	expect(text()).toContain('18 days');
});

test('Race today', () => {
	/** spec: season-plan / Season summary / Race today */
	show({ next_race: race({ start_date: '2027-06-07' }) });
	expect(text()).toContain('Today');
	expect(text()).not.toContain('0 days');
});

test('No races ahead', () => {
	/** spec: season-plan / Season summary / No races ahead */
	show({});
	expect(text()).toContain('No race is planned');
	[...document.querySelectorAll('button')]
		.find((b) => b.textContent.includes('Add a race'))!
		.click();
	expect(onadd).toHaveBeenCalled();
});

test('Fitness change', () => {
	/** spec: season-plan / Season summary / Fitness change */
	show({});
	expect(text()).toContain('Fitness 52 (+4)');
	expect(text()).toContain('Form -6 (-8)');
});

test('Nothing planned', () => {
	/** spec: season-plan / Plan completion / Nothing planned */
	show({ completion_pct: null });
	expect(text()).not.toContain('Completion');
	document.body.innerHTML = '';
	show({ completion_pct: 90 });
	expect(text()).toContain('Completion 90%');
});

test('Only an A race ahead shows no add-a-race link', () => {
	const a = race({ name: 'Cup A', priority: 'A', start_date: '2027-06-25' });
	show({ next_race: a, next_a_race: a });
	expect(text()).toContain('18 days');
	expect(text()).not.toContain('Add a race');
});
