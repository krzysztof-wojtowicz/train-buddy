import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import WorkoutForm from '#lib/WorkoutForm.svelte';

const SPORTS = [{ key: 'ride', name: 'Ride', family: 'ride', has_gps: true, indoor: false }];
const RUN = { key: 'run', name: 'Run', family: 'run', has_gps: true, indoor: false };
let ignored: string[] = [];
const fetchMock = vi.fn((_u: string, init?: RequestInit) =>
	Promise.resolve({
		ok: true,
		json: () =>
			Promise.resolve(
				_u === '/api/plan/estimate'
					? { duration_s: 600, load: 4, complete: false, ignored_repeats: ignored }
					: {}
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
	ignored = [];
	fetchMock.mockClear();
	onsaved.mockClear();
	oncancel.mockClear();
});

const oncancel = vi.fn();
const render = (workout: object | null = null, today = '2026-12-23', sports = SPORTS) => {
	m = mount(WorkoutForm, {
		target: document.body,
		props: {
			workout: workout as never,
			date: '2026-12-24',
			sports,
			today,
			onsaved,
			oncancel
		}
	});
};
const btn = (t: string) =>
	[...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === t)!;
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
		/10\s+min,\s+load\s+4\s*\(estimate incomplete\)/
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
	expect(url).toBe('/api/plan/workouts?today=2026-12-23');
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
	btn('Delete').click();
	flushSync();
	btn('Confirm delete').click();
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

test('ignored repeat warned', async () => {
	// spec: planner / Add and edit workouts / Ignored repeat warned
	ignored = ['3x'];
	render();
	type(document.querySelector('textarea')!, '- 10m Z2\n3x\n- 4m 95%');
	await vi.advanceTimersByTimeAsync(300);
	flushSync();
	expect(document.querySelector('.warning')!.textContent).toMatch(/"3x" is ignored.*blank line/);
});

test('no warning without ignored repeats', async () => {
	// plain check, no spec scenario
	render();
	type(document.querySelector('textarea')!, '- 10m Z1');
	await vi.advanceTimersByTimeAsync(300);
	flushSync();
	expect(document.querySelector('.warning')).toBeNull();
});

test('duplicate ignored headers each get a warning line', async () => {
	// spec: planner / Add and edit workouts / Ignored repeat warned
	ignored = ['3x', '3x'];
	render();
	type(document.querySelector('textarea')!, '- 10m Z2\n3x\n- 4m 95%\n3x\n- 4m 95%');
	await vi.advanceTimersByTimeAsync(300);
	flushSync();
	expect(document.querySelectorAll('.warning')).toHaveLength(2);
});

test('form buttons carry their variants', () => {
	// spec: app-shell / Shared buttons / Same look on every screen, Destructive action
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
	const v = (t: string) =>
		[...document.querySelectorAll('button')].find((b) => b.textContent === t)!.dataset.variant;
	expect([v('Save'), v('Cancel'), v('Delete')]).toEqual(['primary', 'secondary', 'danger']);
});

const PLANNED = {
	id: 5,
	date: '2026-12-24',
	sport_key: 'ride',
	name: 'x',
	description: '- 1h Z2',
	manual_duration_s: null,
	manual_load: null,
	estimate: null,
	duration_s: 3600,
	load: 50
};

test('dialog layout: title, fields, footer order', () => {
	// spec: app-shell / Shared dialog / Dialog layout
	render(PLANNED);
	expect(document.querySelector('dialog')!.getAttribute('aria-label')).toBe('Edit workout');
	const footer = [...document.querySelectorAll('.actions button')].map((b) => b.textContent.trim());
	expect(footer).toEqual(['Delete', 'Cancel', 'Save']);
});

test('past dates not selectable', () => {
	// spec: planner / Workout dialog fields / Past dates not selectable
	render();
	(document.querySelector('.picker .trigger') as HTMLButtonElement).click();
	flushSync();
	const day = (d: string) => document.querySelector<HTMLButtonElement>(`[data-date="${d}"]`)!;
	expect([day('2026-12-22').disabled, day('2026-12-23').disabled]).toEqual([true, false]);
});

test('sport picked by family', () => {
	// spec: planner / Workout dialog fields / Sport picked by family
	render();
	const pickers = document.querySelectorAll<HTMLButtonElement>('.picker .trigger');
	pickers[1].click();
	flushSync();
	const rows = [...document.querySelectorAll('[role=listbox] li')];
	expect(rows[0].getAttribute('role')).toBe('presentation');
	expect(document.querySelectorAll('[role=listbox] li.family').length).toBeGreaterThan(0);
});

test('forward-only 422 shown as a dialog error', async () => {
	// spec: training-plan / Planning only forward / Move into the past rejected
	fetchMock.mockImplementationOnce(() =>
		Promise.resolve({
			ok: false,
			status: 422,
			json: () => Promise.resolve({ detail: 'Not in the past' })
		} as never)
	);
	render();
	type(document.querySelector('input:not([type])')!, 'Late');
	document.querySelector('form')!.requestSubmit();
	await vi.advanceTimersByTimeAsync(0);
	flushSync();
	expect(document.querySelector('.error')!.textContent).toContain('Not in the past');
	expect(onsaved).not.toHaveBeenCalled();
});

test('open a skipped workout: read-only with Delete and Close', () => {
	// spec: planner / Past workouts read-only / Open a skipped workout
	render({ ...PLANNED, date: '2026-12-21' });
	expect(document.querySelector('form')).toBeNull();
	expect(document.querySelector('.mono')!.textContent).toBe('- 1h Z2');
	const footer = [...document.querySelectorAll('.actions button')].map((b) => b.textContent.trim());
	expect(footer).toEqual(['Delete', 'Close']);
});

test('delete not confirmed', async () => {
	// spec: planner / Delete needs confirmation / Delete not confirmed
	render({ ...PLANNED, date: '2026-12-21' });
	btn('Delete').click();
	flushSync();
	btn('Close').click();
	await vi.advanceTimersByTimeAsync(0);
	expect(fetchMock).not.toHaveBeenCalled();
	expect(oncancel).toHaveBeenCalled();
});

test('delete a past workout after confirming calls the API', async () => {
	// spec: planner / Past workouts read-only / Delete a past workout
	render({ ...PLANNED, date: '2026-12-21' });
	btn('Delete').click();
	flushSync();
	btn('Confirm delete').click();
	await vi.advanceTimersByTimeAsync(0);
	expect((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].method).toBe('DELETE');
	expect(onsaved).toHaveBeenCalled();
});

test('new workout defaults to Run when the catalog has it', async () => {
	render(null, '2026-12-23', [SPORTS[0], RUN]);
	type(document.querySelector('input:not([type])')!, 'Easy');
	type(document.querySelector('input[type=number]')!, '30');
	document.querySelector('form')!.requestSubmit();
	await vi.advanceTimersByTimeAsync(0);
	const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
	expect((JSON.parse(init.body as string) as { sport_key: string }).sport_key).toBe('run');
});
