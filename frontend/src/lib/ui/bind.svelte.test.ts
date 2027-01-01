import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import DateRangePicker from './DateRangePicker.svelte';
import SportPicker from './SportPicker.svelte';

// calendars open on the current month
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T12:00:00Z') }));
afterAll(() => void vi.useRealTimers());

// Reactive bind: the trigger label must follow the bound state after a click.
test('SportPicker label updates after a pick', async () => {
	// spec: activity-log / Sport filter picker / Pick a sport
	const s = $state<{ value: { kind: 'sport' | 'family'; key: string } | null }>({ value: null });
	const sports = [
		{ key: 'run', name: 'Run', family: 'run', has_gps: true, indoor: false },
		{ key: 'ride', name: 'Ride', family: 'ride', has_gps: true, indoor: false }
	];
	const m = mount(SportPicker, {
		target: document.body,
		props: {
			sports,
			all: true,
			get value() {
				return s.value;
			},
			set value(v) {
				s.value = v;
			}
		}
	});
	flushSync();
	const trigger = () => document.querySelector<HTMLButtonElement>('.trigger')!;
	expect(trigger().textContent.trim()).toBe('All sports');
	trigger().click();
	flushSync();
	[...document.querySelectorAll<HTMLElement>('[role=option]')][2].click();
	flushSync();
	expect(trigger().textContent.trim()).toBe('Ride');
	await new Promise((r) => setTimeout(r));
	void unmount(m);
	document.body.innerHTML = '';
});

test('DateRangePicker label updates after picking and clearing', async () => {
	// spec: activity-log / Date range and name filters on screen / Pick a date range, Clear the range
	const s = $state({ from: '', to: '' });
	const m = mount(DateRangePicker, {
		target: document.body,
		props: {
			get from() {
				return s.from;
			},
			set from(v: string) {
				s.from = v;
			},
			get to() {
				return s.to;
			},
			set to(v: string) {
				s.to = v;
			}
		}
	});
	flushSync();
	const trigger = () => document.querySelector<HTMLButtonElement>('.trigger')!;
	expect(trigger().textContent.trim()).toBe('Any date');
	trigger().click();
	flushSync();
	for (const d of ['2026-12-01', '2026-12-07']) {
		document.querySelector<HTMLElement>(`[data-date="${d}"]`)!.click();
		flushSync();
	}
	expect(trigger().textContent.trim()).toBe('1 Dec – 7 Dec 2026');
	trigger().click();
	flushSync();
	[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Clear')!.click();
	flushSync();
	expect(trigger().textContent.trim()).toBe('Any date');
	await new Promise((r) => setTimeout(r));
	void unmount(m);
	document.body.innerHTML = '';
});

test('DateRangePicker single label shows the picked date', async () => {
	// spec: workout-editor / Workout dialog fields (single date picker label)
	const s = $state({ from: '', to: '' });
	const m = mount(DateRangePicker, {
		target: document.body,
		props: {
			single: true,
			get from() {
				return s.from;
			},
			set from(v: string) {
				s.from = v;
			},
			get to() {
				return s.to;
			},
			set to(v: string) {
				s.to = v;
			}
		}
	});
	flushSync();
	const trigger = () => document.querySelector<HTMLButtonElement>('.trigger')!;
	trigger().click();
	flushSync();
	document.querySelector<HTMLElement>('[data-date="2026-12-09"]')!.click();
	flushSync();
	expect(trigger().textContent.trim()).toBe('9 Dec 2026');
	await new Promise((r) => setTimeout(r));
	void unmount(m);
	document.body.innerHTML = '';
});
