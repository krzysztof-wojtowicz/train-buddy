import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import WorkoutForm from '#lib/WorkoutForm.svelte';

const SPORTS = [{ key: 'ride', name: 'Ride', family: 'ride', has_gps: true, indoor: false }];
const WARMUP = {
	kind: 'step',
	type: 'warmup',
	length: { unit: 's', value: 900 },
	target: { kind: 'power', mode: 'zone', low: 1, high: null }
};
const RUN = { key: 'run', name: 'Run', family: 'run', has_gps: true, indoor: false };
let missing: string[] = [];
let est: object = {};
const fetchMock = vi.fn((_u: string, init?: RequestInit) =>
	Promise.resolve({
		ok: true,
		json: () =>
			Promise.resolve(
				_u === '/api/plan/estimate'
					? { duration_s: 600, load: 4, complete: false, missing, segments: [], ...est }
					: _u === '/api/plan/templates' && !init
						? templates
						: {}
			),
		init
	})
);
let templates: object[] = [];
// Template list reads are incidental to most tests: hide them from call assertions.
const calls = () =>
	fetchMock.mock.calls.filter(
		([u, i]) => !(u === '/api/plan/templates' && !i) && !u.startsWith('/api/plan/zones')
	) as unknown as [string, RequestInit][];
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
	missing = [];
	templates = [];
	est = {};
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

const settle = async () => {
	await vi.advanceTimersByTimeAsync(300);
	flushSync();
};

test('estimate above the steps', async () => {
	// spec: workout-editor / Add and edit workouts with steps / Estimate above the steps
	render();
	await settle();
	const h3 = [...document.querySelectorAll('h3')].find((h) => h.textContent === 'Steps')!;
	expect(
		document.querySelector('.estimate')!.compareDocumentPosition(h3) &
			Node.DOCUMENT_POSITION_FOLLOWING
	).toBeTruthy();
});

test('estimate while editing steps', async () => {
	// spec: workout-editor / Add and edit workouts with steps / Estimate while editing steps
	render();
	await settle();
	expect(calls()).toHaveLength(1);
	const [url, init] = calls()[0];
	expect(url).toBe('/api/plan/estimate');
	expect(JSON.parse(init.body as string)).toMatchObject({ sport_key: 'ride' });
	const text = document.querySelector('.estimate')!.textContent;
	expect(text).toMatch(/10\s+min/);
	expect(text).toMatch(/4\s*Load/);
	expect(document.querySelector('.badge')!.textContent).toBe('incomplete');
	expect(document.querySelector('svg[aria-label="Workout profile"]')).not.toBeNull();
});

test('save sends the expected body without manual values', async () => {
	// spec: workout-editor / Workout dialog fields / No manual values
	render();
	type(document.querySelector('input:not([type])')!, 'Threshold');
	document.querySelector('form')!.requestSubmit();
	await vi.advanceTimersByTimeAsync(0);
	const [url, init] = calls()[0];
	expect(url).toBe('/api/plan/workouts?today=2026-12-23');
	expect(JSON.parse(init.body as string)).toEqual({
		date: '2026-12-24',
		sport_key: 'ride',
		name: 'Threshold',
		note: '',
		steps: [WARMUP]
	});
	expect(onsaved).toHaveBeenCalled();
});

test('delete calls the API', async () => {
	// spec: workout-editor / Add and edit workouts with steps / Delete a workout
	render({
		id: 5,
		date: '2026-12-24',
		sport_key: 'ride',
		name: 'x',
		note: '',
		steps: [],
		estimate: null
	});
	btn('Delete').click();
	flushSync();
	btn('Confirm delete').click();
	await vi.advanceTimersByTimeAsync(0);
	const [url, init] = calls()[0];
	expect([url, init.method]).toEqual(['/api/plan/workouts/5', 'DELETE']);
	expect(onsaved).toHaveBeenCalled();
});

test('add a workout with one 1-hour power zone 2 step', async () => {
	// spec: workout-editor / Add and edit workouts with steps / Add a workout
	est = { duration_s: 3600, load: 42, complete: true };
	render();
	type(document.querySelector('input:not([type])')!, 'Threshold');
	(document.querySelector('.summary') as HTMLElement).click();
	flushSync();
	btn('Interval').click();
	btn('Power').click();
	btn('Zone').click();
	flushSync();
	type(document.querySelector('[aria-label="Minutes"]')!, '60');
	await vi.advanceTimersByTimeAsync(300);
	flushSync();
	expect(document.querySelector('.estimate')!.textContent).toMatch(/1\s*h\s*0\s*min.*42\s*Load/);
	document.querySelector('form')!.requestSubmit();
	await vi.advanceTimersByTimeAsync(0);
	const post = calls().find(([u]) => u === '/api/plan/workouts?today=2026-12-23')!;
	expect(JSON.parse(post[1].body as string)).toMatchObject({
		name: 'Threshold',
		steps: [
			{
				kind: 'step',
				type: 'interval',
				length: { unit: 's', value: 3600 },
				target: { kind: 'power', mode: 'zone', low: 2, high: null }
			}
		]
	});
	expect(onsaved).toHaveBeenCalled();
});

test('no manual values, date and sport in one row', () => {
	// spec: workout-editor / Workout dialog fields / No manual values
	render();
	expect(document.querySelector('input[type=number]')).toBeNull();
	expect(document.body.textContent).not.toMatch(/optional/);
	const row = document.querySelector('.pick')!;
	expect(row.querySelectorAll('.picker')).toHaveLength(2);
});

test('default warm-up for a ride', () => {
	// spec: workout-editor / Add and edit workouts with steps / Default warm-up for a ride
	render(null, '2026-12-23', [RUN, { ...RUN, key: 'ride', name: 'Ride', family: 'ride' }]);
	const pick = (name: string) => {
		(document.querySelectorAll('.pick .trigger')[1] as HTMLElement).click();
		flushSync();
		[...document.querySelectorAll<HTMLElement>('[role=option]')]
			.find((o) => o.textContent.trim() === name)!
			.click();
		flushSync();
	};
	const first = () => document.querySelector('.summary')!.textContent.trim();
	pick('Ride');
	expect(first()).toBe('Warm up · 15 min · Z1');
	pick('Run');
	expect(first()).toBe('Warm up · 15 min · Z1 HR');
	// An edited step list is left alone on a sport change.
	btn('+ Step').click();
	flushSync();
	pick('Ride');
	expect(document.querySelectorAll('.summary')[0].textContent.trim()).toBe(
		'Warm up · 15 min · Z1 HR'
	);
});

test('default warm-up for a new workout', () => {
	// spec: workout-editor / Add and edit workouts with steps / Default warm-up
	render(null, '2026-12-23', [RUN]);
	expect(document.querySelector('.summary')!.textContent.trim()).toBe('Warm up · 15 min · Z1 HR');
});

test('threshold pace missing', async () => {
	// spec: workout-editor / Missing threshold hint / Threshold pace missing
	missing = ['threshold_pace'];
	render(null, '2026-12-23', [RUN]);
	await settle();
	expect(document.querySelector('.warning')!.textContent).toContain(
		'Set threshold pace in intervals.icu to estimate the load of pace steps'
	);
});

test('average speed missing', async () => {
	// spec: workout-editor / Missing threshold hint / Average speed missing
	missing = ['average_speed'];
	render(null, '2026-12-23', [RUN]);
	await settle();
	expect(document.querySelector('.warning')!.textContent).toContain(
		'Distance steps without a pace need recent activities'
	);
});

test('error message spacing', async () => {
	// spec: workout-editor / Dialog messages / Error message spacing
	render();
	type(document.querySelector('input:not([type])')!, 'Tempo');
	fetchMock.mockImplementation(() =>
		Promise.resolve({
			ok: false,
			status: 422,
			json: () => Promise.resolve({ detail: [{ loc: ['body', 'name'], msg: 'Field required' }] })
		} as never)
	);
	btn('Save as template').click();
	await vi.advanceTimersByTimeAsync(0);
	flushSync();
	const msg = document.querySelector('.error') as HTMLElement;
	expect(msg.textContent).toContain('Name: required');
	expect(getComputedStyle(msg).marginTop).not.toBe('0px');
	fetchMock.mockReset();
});

test('no hint when nothing is missing', async () => {
	// spec: workout-editor / Missing threshold hint / Threshold pace missing
	render();
	await settle();
	expect(document.querySelector('.warning')).toBeNull();
});

test('form buttons carry their variants', () => {
	// spec: app-shell / Shared buttons / Same look on every screen, Destructive action
	render({
		id: 5,
		date: '2026-12-24',
		sport_key: 'ride',
		name: 'x',
		note: '',
		steps: [],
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
	note: 'Easy does it',
	steps: [
		{
			kind: 'step',
			type: 'interval',
			length: { unit: 's', value: 3600 },
			target: { kind: 'power', mode: 'zone', low: 2, high: null }
		}
	],
	estimate: null,
	duration_s: 3600,
	load: 50
};

test('dialog layout: title, fields, footer order', () => {
	// spec: app-shell / Shared dialog / Dialog layout
	render(PLANNED);
	expect(document.querySelector('dialog')!.getAttribute('aria-label')).toBe('Edit workout');
	const footer = [...document.querySelectorAll('.actions button')].map((b) => b.textContent.trim());
	expect(footer).toEqual(['Delete', 'Save as template', 'Cancel', 'Save']);
});

test('past dates not selectable', () => {
	// spec: workout-editor / Workout dialog fields / Past dates not selectable
	render();
	(document.querySelector('.picker .trigger') as HTMLButtonElement).click();
	flushSync();
	const day = (d: string) => document.querySelector<HTMLButtonElement>(`[data-date="${d}"]`)!;
	expect([day('2026-12-22').disabled, day('2026-12-23').disabled]).toEqual([true, false]);
});

test('sport picked by family', () => {
	// spec: workout-editor / Workout dialog fields / Sport picked by family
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
	render();
	await vi.advanceTimersByTimeAsync(0); // the zones read goes first
	fetchMock.mockImplementationOnce(() =>
		Promise.resolve({
			ok: false,
			status: 422,
			json: () => Promise.resolve({ detail: 'Not in the past' })
		} as never)
	);
	type(document.querySelector('input:not([type])')!, 'Late');
	document.querySelector('form')!.requestSubmit();
	await vi.advanceTimersByTimeAsync(0);
	flushSync();
	expect(document.querySelector('.error')!.textContent).toContain('Not in the past');
	expect(onsaved).not.toHaveBeenCalled();
});

test('open a skipped workout: read-only with Delete and Close', () => {
	// spec: workout-editor / Past workouts read-only / Open a skipped workout
	render({ ...PLANNED, date: '2026-12-21' });
	expect(document.querySelector('form')).toBeNull();
	expect(document.querySelector('textarea')!.value).toBe('Easy does it');
	expect(document.querySelector('.block')!.textContent).toContain('Interval · 1 h · Z2');
	const footer = [...document.querySelectorAll('.actions button')].map((b) => b.textContent.trim());
	expect(footer).toEqual(['Delete', 'Close', 'Save note']);
});

test('add a note to a skipped workout', async () => {
	// spec: workout-editor / Past workouts read-only / Note of a skipped workout
	render({ ...PLANNED, date: '2026-12-21', note: '' });
	type(document.querySelector('textarea')!, 'Too tired');
	btn('Save note').click();
	await vi.advanceTimersByTimeAsync(0);
	expect(calls()).toHaveLength(1);
	const [url, init] = calls()[0];
	expect([url, init.method, JSON.parse(init.body as string)]).toEqual([
		`/api/plan/workouts/${PLANNED.id}/note?today=2026-12-23`,
		'PUT',
		{ note: 'Too tired' }
	]);
	expect(onsaved).toHaveBeenCalledWith('2026-12-21');
});

const text = (s: string) => document.querySelector(s)!.textContent.replace(/\s+/g, ' ').trim();
const step = (type: string, unit: string, value: number) => ({
	kind: 'step',
	type,
	length: { unit, value },
	target: null
});

test('preview of skipped intervals', () => {
	// spec: workout-editor / Preview of a past workout / Skipped intervals
	render(
		{
			...PLANNED,
			date: '2026-12-21',
			sport_key: 'run',
			name: 'Intervals',
			status: 'skipped',
			steps: [
				step('warmup', 's', 900),
				{ kind: 'repeat', count: 5, steps: [step('interval', 'm', 1000), step('rest', 's', 120)] },
				step('cooldown', 's', 600)
			],
			estimate: { segments: [{ type: 'interval', duration_s: 60, intensity: 0.8 }] }
		},
		'2026-12-23',
		[RUN]
	);
	const body = text('dialog .body');
	for (const part of ['Intervals', 'Run', 'Mon, 21 Dec 2026', 'Skipped'])
		expect(body).toContain(part);
	expect(document.querySelector('[data-sport-icon=run]')).not.toBeNull();
	expect(
		[...document.querySelectorAll('.fig')].map((f) => f.textContent.replace(/\s+/g, ''))
	).toEqual(['1h0minDuration', '50Load']);
	expect(document.querySelector('svg[aria-label="Workout profile"]')).not.toBeNull();
	const repeat = document.querySelector('.repeat')!;
	expect(repeat.firstElementChild!.textContent).toBe('5x'); // one box: the sign stays by the number
	expect([...repeat.querySelectorAll('.block')].map((b) => b.textContent.trim())).toEqual([
		'Interval · 1 km',
		'Rest · 2 min'
	]);
	const blocks = [...document.querySelectorAll<HTMLElement>('.block')];
	expect(blocks).toHaveLength(4);
	expect(blocks[0].style.getPropertyValue('--bar')).toBe('var(--step-warmup)');
});

test('preview without steps', () => {
	// spec: workout-editor / Preview of a past workout / Without steps
	render(
		{
			...PLANNED,
			date: '2026-12-21',
			sport_key: 'padel',
			status: 'skipped',
			steps: [],
			duration_s: null,
			load: null
		},
		'2026-12-23',
		[{ ...RUN, key: 'padel', name: 'Padel', family: 'racket' }]
	);
	const body = text('dialog .body');
	for (const part of ['Padel', 'Mon, 21 Dec 2026', 'Skipped']) expect(body).toContain(part);
	expect(document.querySelector('svg[aria-label="Workout profile"]')).toBeNull();
	expect(document.querySelector('.fig, .block')).toBeNull();
});

test('preview of an unknown sport leaves out what is missing', () => {
	// spec: workout-editor / Preview of a past workout / Without steps (no note, status or segments)
	render({
		...PLANNED,
		date: '2026-12-22',
		sport_key: 'curling',
		note: '',
		estimate: { segments: [] }
	});
	expect(text('.preview h3 + small')).toBe('curling · Tue, 22 Dec 2026');
	expect(document.querySelector('.status, svg[aria-label="Workout profile"]')).toBeNull();
	expect(text('.block')).toBe('Interval · 1 h · Z2');
});

test('preview shows swim pace per 100 m', () => {
	// spec: workout-editor / Preview of a past workout / Skipped intervals (target)
	const swim = {
		...step('interval', 'm', 100),
		target: { kind: 'pace', mode: 'absolute', low: 1, high: null }
	};
	render({ ...PLANNED, date: '2026-12-21', sport_key: 'swim', steps: [swim] }, '2026-12-23', [
		{ ...RUN, key: 'swim', name: 'Swim', family: 'swim' }
	]);
	expect(text('.block')).toBe('Interval · 100 m · 1:40 /100m');
});

test('a workout dated today is not read-only', () => {
	// spec: workout-editor / Past workouts read-only / Open a skipped workout (boundary)
	render({ ...PLANNED, date: '2026-12-23' });
	expect(document.querySelector('form')).not.toBeNull();
	expect(document.querySelector('.preview')).toBeNull();
});

test('delete not confirmed', async () => {
	// spec: workout-editor / Delete needs confirmation / Delete not confirmed
	render({ ...PLANNED, date: '2026-12-21' });
	btn('Delete').click();
	flushSync();
	btn('Close').click();
	await vi.advanceTimersByTimeAsync(0);
	expect(fetchMock).not.toHaveBeenCalled();
	expect(oncancel).toHaveBeenCalled();
});

test('delete a past workout after confirming calls the API', async () => {
	// spec: workout-editor / Past workouts read-only / Delete a past workout
	render({ ...PLANNED, date: '2026-12-21' });
	btn('Delete').click();
	flushSync();
	btn('Confirm delete').click();
	await vi.advanceTimersByTimeAsync(0);
	expect(calls()[0][1].method).toBe('DELETE');
	expect(onsaved).toHaveBeenCalled();
});

test('new workout defaults to Run when the catalog has it', async () => {
	render(null, '2026-12-23', [SPORTS[0], RUN]);
	type(document.querySelector('input:not([type])')!, 'Easy');
	document.querySelector('form')!.requestSubmit();
	await vi.advanceTimersByTimeAsync(0);
	const [, init] = calls()[0];
	expect((JSON.parse(init.body as string) as { sport_key: string }).sport_key).toBe('run');
});

const press = (el: Element, key: string) => {
	el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
	flushSync();
};
const T1 = {
	id: 1,
	sport_key: 'run',
	name: 'Intervals 10x1km',
	note: 'hard',
	steps: PLANNED.steps
};
const T2 = { ...T1, id: 2, sport_key: 'ride', name: 'Sweet spot' };
const SPORTS2 = [SPORTS[0], RUN];
const flush = async () => {
	await vi.advanceTimersByTimeAsync(0);
	flushSync();
};
const openMenu = async () => {
	await flush();
	btn('From template').click();
	flushSync();
};
const bodies = (): unknown[][] =>
	calls().map(([u, i]) => [
		u,
		i.method,
		i.body ? (JSON.parse(i.body as string) as unknown) : undefined
	]);

test('save as template without a name', async () => {
	// spec: workout-library / Save as template in the dialog / Save without a name
	render();
	await flush();
	fetchMock.mockClear();
	btn('Save as template').click();
	await flush();
	expect(document.querySelector('.error')!.textContent).toBe('Name is required');
	expect(bodies()).toEqual([]);
});

test('save the current workout as a template', async () => {
	// spec: workout-library / Save as template in the dialog / Save the current workout as a template
	render(null, '2026-12-23', SPORTS2);
	type(document.querySelector('input:not([type])')!, 'Intervals 10x1km');
	await flush();
	templates = [T1];
	btn('Save as template').click();
	await flush();
	expect(bodies()[0]).toMatchObject(['/api/plan/templates', 'POST', { name: 'Intervals 10x1km' }]);
	expect(document.querySelector('.success')!.textContent).toContain('Template saved');
	expect(document.querySelector('dialog')).not.toBeNull();
	expect(onsaved).not.toHaveBeenCalled();
	expect(btn('From template').disabled).toBe(false);
});

test('fill the dialog from a template, keeping the date', async () => {
	// spec: workout-library / Fill from a template / Fill the dialog
	templates = [T2];
	render(null, '2026-12-23', SPORTS2);
	await openMenu();
	(document.querySelector('[aria-label=Templates] li.row button') as HTMLElement).click();
	flushSync();
	expect(document.querySelector<HTMLInputElement>('input:not([type])')!.value).toBe(T2.name);
	expect(document.querySelector('textarea')!.value).toBe('hard');
	expect(document.querySelector('.summary')).not.toBeNull();
	expect(calls().every(([, i]) => i.method !== 'POST')).toBe(true);
	document.querySelector('form')!.requestSubmit();
	await flush();
	expect(bodies()[0]).toMatchObject([
		'/api/plan/workouts?today=2026-12-23',
		'POST',
		{ date: '2026-12-24', sport_key: 'ride' }
	]);
});

test('template edits stay local', async () => {
	// spec: workout-library / Fill from a template / Template edits stay local
	templates = [T1];
	render(null, '2026-12-23', SPORTS2);
	await openMenu();
	(document.querySelector('[aria-label=Templates] li.row button') as HTMLElement).click();
	flushSync();
	const before = structuredClone(T1.steps);
	(document.querySelector('.summary') as HTMLElement).click();
	flushSync();
	type(document.querySelector('[aria-label="Minutes"]')!, '30');
	document.querySelector('form')!.requestSubmit();
	await flush();
	expect(calls().some(([u, i]) => u.startsWith('/api/plan/templates') && i.method)).toBe(false);
	const post = bodies()[0][2] as { steps: { length: { value: number } }[] };
	expect(post.steps[0].length.value).toBe(1800);
	expect(T1.steps).toEqual(before);
});

test('delete from the list needs a second press', async () => {
	// spec: workout-library / Fill from a template / Delete from the list
	templates = [T1, T2];
	render(null, '2026-12-23', SPORTS2);
	await openMenu();
	expect([...document.querySelectorAll('.fam')].map((e) => e.textContent)).toEqual(['Run', 'Ride']);
	const x = () => document.querySelector<HTMLElement>('[aria-label$="template Intervals 10x1km"]')!;
	const icon = document.querySelector<HTMLElement>('[aria-label=Templates] .ico')!;
	expect(icon.style.color).toBe('var(--sport-run)');
	x().click();
	flushSync();
	expect(x().textContent).toBe('Confirm');
	expect(calls().some(([, i]) => i.method === 'DELETE')).toBe(false);
	templates = [T2];
	x().click();
	await flush();
	expect(bodies()[0]).toEqual(['/api/plan/templates/1', 'DELETE', undefined]);
	expect(document.body.textContent).not.toContain('Intervals 10x1km');
});

test('the templates menu is a layer of its own inside the dialog', async () => {
	// spec: app-shell / Option lists in one layer / Escape closes the list first
	templates = [T1];
	render(null, '2026-12-23', SPORTS2);
	await openMenu(); // a click with detail 0: by keyboard
	expect(document.querySelector('dialog [popover=auto] [aria-label=Templates]')).not.toBeNull();
	press(document.querySelector('[popover]')!, 'ArrowDown');
	expect(document.activeElement!.textContent).toContain(T1.name);
	press(document.activeElement!, 'Escape');
	expect(document.querySelector('[popover]')).toBeNull();
	expect(document.querySelector('dialog')).not.toBeNull();
	expect(oncancel).not.toHaveBeenCalled();
	expect(document.activeElement).toBe(btn('From template'));
});

test('no templates disables From template', async () => {
	// spec: workout-library / Fill from a template / No templates
	render();
	await flush();
	expect(btn('From template').disabled).toBe(true);
});

test('the workout dialog opens with no control focused', () => {
	// spec: app-shell / No field is focused on opening / Open a dialog on a phone
	render();
	flushSync();
	expect(document.activeElement).toBe(document.querySelector('dialog'));
});

test('messages sit by the footer, outside the scrolling body', async () => {
	// spec: app-shell / Dialogs on a phone (edge: a message after Save stays in view)
	render();
	await flush();
	expect(document.querySelector('dialog')!.classList.contains('tall')).toBe(true);
	btn('Save as template').click();
	await flush();
	expect(document.querySelector('.actions .error')).not.toBeNull();
	expect(document.querySelector('dialog .body .error')).toBeNull();
});

test('a past workout opens in a dialog of its own height', () => {
	// spec: workout-editor / Workout dialog on a phone (edge: only the editor keeps the full height)
	render({ id: 1, date: '2026-12-01', sport_key: 'ride', name: 'Old', note: '', steps: [WARMUP] });
	flushSync();
	expect(document.querySelector('dialog')!.classList.contains('tall')).toBe(false);
});
