import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import WorkoutForm from '#lib/WorkoutForm.svelte';

const SPORTS = [{ key: 'ride', name: 'Ride', family: 'ride', has_gps: true, indoor: false }];
const fetchMock = vi.fn((_u: string, init?: RequestInit) =>
	Promise.resolve({
		ok: true,
		json: () =>
			Promise.resolve(
				_u === '/api/plan/estimate' ? { duration_s: 600, load: 4, complete: false } : {}
			),
		init
	})
);
let m: object | undefined;
const onsaved = vi.fn();

beforeEach(() => {
	vi.useFakeTimers();
	vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
	if (m) void unmount(m);
	document.body.innerHTML = '';
	vi.useRealTimers();
	vi.unstubAllGlobals();
	fetchMock.mockClear();
	onsaved.mockClear();
});

const render = (workout: object | null = null) => {
	m = mount(WorkoutForm, {
		target: document.body,
		props: {
			workout: workout as never,
			date: '2026-12-24',
			sports: SPORTS,
			onsaved,
			oncancel: vi.fn()
		}
	});
};
const type = (el: HTMLInputElement | HTMLTextAreaElement, v: string) => {
	el.value = v;
	el.dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
};

test('estimate while typing', async () => {
	// spec: planner / Add and edit workouts / Estimate while typing
	render();
	type(document.querySelector('textarea')!, '- 10m Z1\n- 5km Z3');
	await vi.advanceTimersByTimeAsync(300);
	flushSync();
	expect(fetchMock).toHaveBeenCalledOnce();
	expect(document.querySelector('.estimate')!.textContent).toMatch(
		/10 min, load 4\s*\(estimate incomplete\)/
	);
});

test('save sends the expected body, duration in seconds', async () => {
	// spec: planner / Add and edit workouts / Add a workout
	render();
	type(document.querySelector('input:not([type])')!, 'Threshold');
	type(document.querySelector('input[type=number]')!, '45');
	document.querySelector('form')!.requestSubmit();
	await vi.advanceTimersByTimeAsync(0);
	const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
	expect(url).toBe('/api/plan/workouts');
	expect(JSON.parse(init.body as string)).toEqual({
		date: '2026-12-24',
		sport_key: 'ride',
		name: 'Threshold',
		description: '',
		manual_duration_s: 2700,
		manual_load: null
	});
	expect(onsaved).toHaveBeenCalled();
});

test('delete calls the API', async () => {
	// spec: planner / Add and edit workouts / Delete a workout
	render({
		id: 5,
		date: '2026-12-24',
		sport_key: 'ride',
		name: 'x',
		description: '',
		manual_duration_s: null,
		manual_load: null,
		estimate: null
	});
	[...document.querySelectorAll('button')].find((b) => b.textContent === 'Delete')!.click();
	await vi.advanceTimersByTimeAsync(0);
	const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
	expect([url, init.method]).toEqual(['/api/plan/workouts/5', 'DELETE']);
	expect(onsaved).toHaveBeenCalled();
});

test('manual load 0 is sent as 0, not null', async () => {
	// spec: planner / Add and edit workouts / Add a workout
	render();
	type(document.querySelector('input:not([type])')!, 'Rest');
	const [dur, load] = document.querySelectorAll<HTMLInputElement>('input[type=number]');
	type(load, '0');
	expect(dur.value).toBe('');
	document.querySelector('form')!.requestSubmit();
	await vi.advanceTimersByTimeAsync(0);
	const init = fetchMock.mock.calls[0][1] as RequestInit;
	expect(JSON.parse(init.body as string)).toMatchObject({
		manual_load: 0,
		manual_duration_s: null
	});
});
