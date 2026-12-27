import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import Card from '#lib/GoalsCard.svelte';
import cardSource from '#lib/GoalsCard.svelte?raw';
import dialogSource from '#lib/GoalDialog.svelte?raw';

const TODAY = '2026-12-29';
const goal = (over: Record<string, unknown> = {}) => ({
	id: 1,
	type: 'ftp',
	name: 'FTP 280',
	family: null,
	target_value: 280,
	deadline: '2027-03-23',
	event_id: null,
	status: 'active',
	start_value: 255,
	current: 265,
	progress: 40,
	...over
});
const CURRENT = { ftp: 264, run_pace: 4, swim_pace: null, fitness: 48.6, weekly_time_s: 18000 };
const event = (id: number, name: string, date: string) => ({
	id,
	type: 'race',
	name,
	start_date: date,
	end_date: date,
	priority: 'A',
	note: ''
});

let goals: ReturnType<typeof goal>[] = [];
let events: ReturnType<typeof event>[] = [];
let failing = false;
type Sent = { method: string; url: string; body: Record<string, unknown> | null };
let sent: Sent[] = [];
// The goals API: writes change what the next read returns.
const fetchMock = vi.fn((url: string, init?: RequestInit) => {
	const method = init?.method ?? 'GET';
	const body = init?.body
		? (JSON.parse(init.body as string) as Record<string, unknown>)
		: (null as Sent['body']);
	const ok = (data: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(data) });
	if (failing) return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
	if (url === '/api/season/events') return ok(events);
	if (!url.startsWith('/api/goals')) throw new Error(`unexpected ${url}`);
	if (method === 'GET') return ok({ current: CURRENT, goals: [...goals] });
	sent.push({ method, url, body });
	const id = Number(url.match(/goals\/(\d+)/)?.[1] ?? 99);
	if (method === 'POST') goals.push(goal({ id, ...body }));
	if (method === 'PUT') goals = goals.map((g) => (g.id === id ? { ...g, ...body } : g));
	if (method === 'DELETE') goals = goals.filter((g) => g.id !== id);
	return ok(goal({ id, ...body }));
});

let mounted: object[] = [];
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(2026, 11, 29, 12));
	goals = [goal()];
	events = [];
	failing = false;
	sent = [];
	vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.useRealTimers();
	vi.unstubAllGlobals();
	fetchMock.mockClear();
});

const text = () => (document.body.textContent ?? '').replaceAll(' ', ' ').replace(/\s+/g, ' ');
const render = async (
	ready = () => expect(document.querySelector('[aria-busy=true]')).toBeNull()
) => {
	mounted.push(mount(Card, { target: document.body }));
	await vi.waitFor(ready);
};
const button = (name: string) =>
	[...document.querySelectorAll('button')].find(
		(b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name
	);
const press = async (name: string) => {
	button(name)!.click();
	await tick();
};
const rows = () =>
	[...document.querySelectorAll('li')].filter((li) => !li.closest('[role=listbox]'));
const bar = (row: Element) => row.querySelector('[role=progressbar]');
const dialog = () => document.querySelector('dialog');
const input = (name: string) => document.querySelector<HTMLInputElement>(`input[name=${name}]`)!;
const type = async (name: string, value: string) => {
	input(name).value = value;
	input(name).dispatchEvent(new Event('input', { bubbles: true }));
	await tick();
};
const pick = async (label: string, option: string) => {
	await press(label);
	[...document.querySelectorAll<HTMLElement>('[role=option]')]
		.find((o) => o.textContent?.trim() === option)!
		.click();
	await tick();
};
const save = async () => {
	await press('Save');
	await vi.waitFor(() => expect(dialog()).toBeNull());
};
const open = async (name: string) => {
	[...document.querySelectorAll<HTMLButtonElement>('li button')]
		.find((b) => b.textContent.includes(name))!
		.click();
	await tick();
};
const comeBack = () => window.dispatchEvent(new Event('focus'));
const reads = () => fetchMock.mock.calls.filter((c) => c[0].startsWith('/api/goals?')).length;

test('a goal shows its values, deadline, event and progress', async () => {
	// spec: goals / Goals card / Goal with progress
	events = [event(7, 'Mazury Cup', '2026-06-01')]; // a past event is still named
	goals = [goal({ event_id: 7 })];
	await render(() => expect(text()).toContain('Mazury Cup'));
	expect(text()).toContain('FTP 280');
	const part = (c: string) => rows()[0].querySelector(c)!.textContent.replace(/\s+/g, ' ').trim();
	expect([part('.value'), part('.now')]).toEqual(['280 W', 'now 265']);
	expect(part('.meta')).toBe('23 Mar 2027 · 12 weeks left · Mazury Cup');
	// reading order: date, target, name, current
	expect(
		[...rows()[0].querySelector('button')!.children].map((c) => c.className.split(' ')[0])
	).toEqual(['meta', 'value', 'line', 'now']);
	const progress = bar(rows()[0])!;
	expect(progress.getAttribute('aria-valuenow')).toBe('40');
	expect(progress.getAttribute('aria-valuetext')).toBe('40%');
	expect(progress.getAttribute('aria-label')).toBe('FTP 280 progress');
	expect(progress.closest('button')).toBeNull(); // a button would hide its role
	expect(fetchMock.mock.calls.map((c) => c[0])).toContain(`/api/goals?today=${TODAY}`);
});

test('a goal without progress has no bar', async () => {
	// spec: goals / Goal rows / Row without progress
	goals = [goal({ type: 'other', name: 'Mobility', target_value: null, progress: null })];
	await render();
	expect(rows()).toHaveLength(1);
	expect(bar(rows()[0])).toBeNull();
	expect(rows()[0].querySelector('.now')!.textContent).toBe('');
});

test('a passed deadline says Overdue', async () => {
	// spec: goals / Goals card / Deadline passed
	goals = [goal({ deadline: '2026-12-28' })];
	await render();
	expect(text()).toContain('Overdue');
});

test('no goals', async () => {
	// spec: goals / Goals card / No goals
	goals = [];
	await render();
	expect(text()).toContain('No goals yet');
	expect(button('Add goal')).toBeDefined();
});

test('goals that cannot load show an error', async () => {
	// spec: goals / Goals card / Goals unavailable
	failing = true;
	await render(() => expect(text()).toContain('Could not load goals'));
	expect(document.querySelector('[role=alert]')).not.toBeNull();
	expect(document.querySelector('.skeleton')).toBeNull();
	expect(button('Add goal')).toBeUndefined(); // the dialog needs the current values
});

test('placeholder rows while loading', async () => {
	// spec: goals / Goals card (design D9: two goal-shaped placeholders)
	await render(() => expect(document.querySelector('.skeleton')).not.toBeNull());
	expect(document.querySelector('[role=progressbar]')).toBeNull();
});

test('finished goals are shown on request, each labelled', async () => {
	// spec: goals / Finished goals / Show finished goals
	goals = [
		goal(),
		goal({ id: 2, name: 'Done A', status: 'achieved' }),
		goal({ id: 3, name: 'Done B', status: 'achieved' }),
		goal({ id: 4, name: 'Left', status: 'dropped' })
	];
	await render();
	expect(rows()).toHaveLength(1);
	expect(button('Show finished (3)')!.getAttribute('aria-expanded')).toBe('false');
	await press('Show finished (3)');
	expect(rows().map((r) => r.textContent.match(/Achieved|Dropped/)?.[0])).toEqual([
		undefined,
		'Achieved',
		'Achieved',
		'Dropped'
	]);
	// spec: goals / Finished goals / Hide finished goals
	expect(button('Show finished (3)')).toBeUndefined();
	expect(button('Hide finished (3)')!.getAttribute('aria-expanded')).toBe('true');
	const shownRows = rows().length;
	await press('Hide finished (3)');
	expect(rows()).toHaveLength(shownRows - 3);
});

test('returning shows a goal saved elsewhere, without placeholders', async () => {
	// spec: goals / Goals refresh on return / Goal added by Claude
	await render();
	goals.push(goal({ id: 2, name: 'From Claude' }));
	comeBack();
	expect(document.querySelector('.skeleton')).toBeNull();
	await vi.waitFor(() => expect(text()).toContain('From Claude'));
});

test('returning leaves an open dialog as it is', async () => {
	// spec: goals / Goals refresh on return (an open dialog is not disturbed)
	await render();
	await open('FTP 280');
	await type('target', '290');
	const before = reads();
	goals = [goal({ name: 'Renamed elsewhere' })];
	comeBack();
	await vi.waitFor(() => expect(reads()).toBe(before + 1));
	await vi.waitFor(() => expect(text()).toContain('Renamed elsewhere'));
	expect(input('target').value).toBe('290');
	expect(input('name').value).toBe('FTP 280');
});

test('adding an FTP goal shows the current value and then the goal', async () => {
	// spec: goals / Goal dialog / Add an FTP goal
	goals = [];
	await render();
	await press('Add goal');
	expect(text()).toContain('Now 264 W');
	await type('target', '280');
	expect(input('name').value).toBe('FTP 280');
	await save();
	expect(sent).toEqual([
		{
			method: 'POST',
			url: `/api/goals?today=${TODAY}`,
			body: {
				type: 'ftp',
				name: 'FTP 280',
				family: null,
				target_value: 280,
				deadline: null,
				event_id: null,
				status: 'active'
			}
		}
	]);
	await vi.waitFor(() => expect(text()).toContain('FTP 280'));
});

test('a pace is stored as a speed', async () => {
	// spec: goals / Goal dialog / Enter a pace
	await render();
	await press('Add goal');
	await pick('Type', 'Threshold pace');
	await type('target', '3:50');
	await save();
	expect(sent[0].body).toMatchObject({ type: 'threshold_pace', family: 'run' });
	expect(sent[0].body!.target_value).toBeCloseTo(1000 / 230, 6);
});

test('an invalid pace keeps the dialog open with a message at the target', async () => {
	// spec: goals / Goal dialog / Invalid pace
	await render();
	await press('Add goal');
	await pick('Type', 'Threshold pace');
	await type('target', 'abc');
	await type('name', 'x');
	await press('Save');
	const described = input('target').getAttribute('aria-describedby')!;
	expect(document.getElementById(described)!.textContent).toContain('m:ss');
	expect(input('target').getAttribute('aria-invalid')).toBe('true');
	expect(dialog()).not.toBeNull();
	expect(sent).toEqual([]);
});

test('the fields follow the type', async () => {
	// spec: goals / Goal dialog (only the fields of the chosen type)
	// spec: goals / Pace goals are for running (the dialog asks for no family)
	await render();
	await press('Add goal');
	const family = () => document.querySelector('[role=group][aria-label=Family]');
	const status = () => document.querySelector('[role=group][aria-label=Status]');
	expect([family(), status()]).toEqual([null, null]);
	await pick('Type', 'Threshold pace');
	expect(family()).toBeNull();
	expect(text()).toContain('Now 4:10 /km');
	await pick('Type', 'Weekly time');
	expect(text()).toContain('Now 5 h');
	expect(input('target').step).toBe('0.5');
	await pick('Type', 'Fitness');
	expect(text()).toContain('Now 49 CTL');
	await pick('Type', 'Other');
	expect(input('target')).toBeNull();
	await press('Save');
	expect(text()).toContain('Enter a name');
	expect(sent).toEqual([]);
});

test('the name follows the target until it is edited', async () => {
	// spec: goals / Goal dialog (design D10: name prefilled until edited)
	await render();
	await press('Add goal');
	await type('target', '280');
	await type('name', 'Big engine');
	await type('target', '290');
	expect(input('name').value).toBe('Big engine');
});

test('editing keeps the type and sends every field', async () => {
	// spec: goals / Goal dialog (type fixed in editing, status changeable)
	events = [event(7, 'Old race', '2026-06-01'), event(8, 'Spring race', '2027-04-01')];
	events.push(event(9, 'Other past race', '2026-05-01'));
	goals = [goal({ type: 'threshold_pace', family: 'run', target_value: 4.35, event_id: 7 })];
	await render(() => expect(text()).toContain('Old race'));
	await open('FTP 280');
	expect(button('Type')).toBeUndefined();
	expect(dialog()!.textContent).toContain('Threshold pace');
	expect(document.querySelector('[role=group][aria-label=Family]')).toBeNull();
	await press('Linked event');
	expect([...document.querySelectorAll('[role=option]')].map((o) => o.textContent.trim())).toEqual([
		'No event',
		'Old race',
		'Spring race'
	]); // events from today on, plus the stored one
	await press('Linked event');
	await press('Achieved');
	await save();
	expect(sent[0]).toEqual({
		method: 'PUT',
		url: `/api/goals/1?today=${TODAY}`,
		body: {
			type: 'threshold_pace',
			name: 'FTP 280',
			family: 'run',
			target_value: 4.35, // untouched: not rounded through m:ss
			deadline: '2027-03-23',
			event_id: 7,
			status: 'achieved'
		}
	});
});

test('the deadline can be removed', async () => {
	// spec: goals / Goal dialog (design D10: deadline removed)
	await render();
	await open('FTP 280');
	await press('Remove deadline');
	expect(text()).toContain('No deadline');
	await save();
	expect(sent[0].body!.deadline).toBeNull();
});

test('deleting takes a second press', async () => {
	// spec: goals / Goal dialog / Delete a goal
	await render();
	await open('FTP 280');
	await press('Delete');
	expect(sent).toEqual([]);
	await press('Confirm delete');
	await vi.waitFor(() => expect(dialog()).toBeNull());
	expect(sent.map((s) => [s.method, s.url])).toEqual([['DELETE', '/api/goals/1']]);
	await vi.waitFor(() => expect(text()).toContain('No goals yet'));
});

test('Escape closes a picker first and then the dialog, saving nothing', async () => {
	// spec: goals / Goal dialog (Escape saves nothing)
	await render();
	await press('Add goal');
	await type('target', '300');
	const escape = async (on: Element) => {
		on.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await tick();
	};
	await press('Type');
	await escape(document.querySelector('[role=option]')!);
	expect(document.querySelector('[role=listbox]')).toBeNull();
	expect(dialog()).not.toBeNull();
	await escape(input('target'));
	expect(dialog()).toBeNull();
	expect(sent).toEqual([]);
});

const reply = (data: unknown, status = 200) =>
	Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(data) });
const settle = () => new Promise((r) => setTimeout(r));
const comeBackNow = () => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date(2026, 11, 29, 12));
	comeBack();
	vi.advanceTimersByTime(50); // past the window that merges the two return events
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(2026, 11, 29, 12));
};

test.each([
	['weekly_time', 10000], // reads 2.78 h
	['ftp', 280.4],
	['other', null]
])('editing a finished %s goal sends it back as stored', async (type, target) => {
	// spec: goals / Goal dialog (a PUT replaces the goal: untouched fields go back as stored)
	goals = [goal({ type, target_value: target, status: 'dropped', event_id: 7 })];
	fetchMock.mockImplementationOnce(() => reply({ current: CURRENT, goals }));
	fetchMock.mockImplementationOnce(() => reply({}, 500)); // the events do not load
	await render();
	await press('Show finished (1)');
	await open('FTP 280');
	await save();
	expect(sent[0].body).toEqual({
		type,
		name: 'FTP 280',
		family: null,
		target_value: target,
		deadline: '2027-03-23',
		event_id: 7,
		status: 'dropped'
	});
});

test.each([
	['Save', 'Event not found'],
	['Confirm delete', 'delete goal 404']
])('a refused %s keeps the dialog and the typed values', async (action, message) => {
	// spec: goals / Goal dialog (failed requests)
	await render();
	await open('FTP 280');
	await type('target', '290');
	if (action !== 'Save') await press('Delete');
	fetchMock.mockImplementationOnce(() => reply({ detail: 'Event not found' }, 404));
	await press(action);
	await vi.waitFor(() => expect(dialog()!.textContent).toContain(message));
	expect(input('target').value).toBe('290');
	expect(button('Save')!.disabled).toBe(false);
});

test('a late answer of an earlier reload is dropped', async () => {
	// spec: goals / Goals refresh on return / Goal added by Claude (two returns in a row)
	await render();
	let late: (() => void) | undefined;
	fetchMock.mockImplementationOnce(
		() =>
			new Promise((r) => {
				late = () => r(reply({ current: CURRENT, goals: [goal({ name: 'Stale' })] }));
			})
	);
	comeBackNow();
	goals = [goal({ name: 'Newest' })];
	comeBackNow();
	await vi.waitFor(() => expect(text()).toContain('Newest'));
	late!();
	await settle();
	expect(text()).toContain('Newest');
	expect(text()).not.toContain('Stale');
});

test('returning retries goals that could not load, and keeps them when a later load fails', async () => {
	// spec: goals / Goals refresh on return (failed requests)
	failing = true;
	await render(() => expect(text()).toContain('Could not load goals'));
	failing = false;
	comeBack();
	await vi.waitFor(() => expect(text()).toContain('now 265'));
	expect(text()).not.toContain('Could not load goals');
	failing = true;
	comeBackNow();
	await settle();
	expect(text()).toContain('now 265');
	expect(text()).not.toContain('Could not load goals');
});

test('a linked event that is not loaded is not shown as No event', async () => {
	// spec: goals / Goals card (editing keeps the linked event)
	goals = [goal({ event_id: 7 })];
	await render();
	await open('FTP 280');
	expect(button('Linked event')!.textContent.trim()).toBe('Linked event (name not loaded)');
	await save();
	expect(sent[0].body!.event_id).toBe(7);
});

const race = (over: Record<string, unknown> = {}) =>
	goal({
		type: 'race',
		name: 'City Half',
		target_value: 6300,
		start_value: null,
		current: null,
		progress: null,
		...over
	});

test('a race shows its finish time and no progress bar', async () => {
	// spec: goals / Race goals / Race with a finish time
	goals = [race({ deadline: '2027-05-16' })];
	await render();
	expect(rows()[0].querySelector('.value')!.textContent.trim()).toBe('1:45:00');
	expect(bar(rows()[0])).toBeNull();
});

test('a race counts down next to the date', async () => {
	// spec: goals / Race goals / Race countdown
	events = [event(7, 'Mazury Cup', '2027-03-23')];
	goals = [race({ target_value: null, event_id: 7 })];
	await render(() => expect(text()).toContain('Mazury Cup'));
	expect(bar(rows()[0])).toBeNull();
	expect(rows()[0].querySelector('.meta')!.textContent.replace(/\s+/g, ' ').trim()).toBe(
		'23 Mar 2027 · 12 weeks left · Mazury Cup'
	);
});

test('an overdue race says so next to the date, a finished one says nothing', async () => {
	// spec: goals / Race goals / Race countdown (edges: passed, finished, no deadline)
	goals = [
		race({ deadline: '2026-12-28' }),
		race({ id: 2, deadline: null }),
		race({ id: 3, status: 'achieved' })
	];
	await render();
	await press('Show finished (1)');
	expect(rows().map((r) => r.querySelector('.meta .overdue')?.textContent ?? '')).toEqual([
		'Overdue',
		'',
		''
	]);
});

test('every row has the same lines, whatever is missing', async () => {
	// spec: goals / Goal rows / Mixed goals
	goals = [
		goal(),
		goal({
			id: 2,
			type: 'other',
			name: 'Mobility',
			target_value: null,
			deadline: null,
			progress: null
		}),
		race({ id: 3 })
	];
	await render();
	const lines = rows().map((r) =>
		[...r.querySelectorAll('.meta, .value, .line, .now, .slot')].map(
			(e) => e.className.split(' ')[0]
		)
	);
	expect(lines).toEqual(Array(3).fill(['meta', 'value', 'line', 'now', 'slot']));
});

test('a long name is one cut line with the full name as a tooltip', async () => {
	// spec: goals / Goal rows / Long name
	const name = 'x'.repeat(120);
	events = [event(7, 'Mazury Cup', '2027-03-23')];
	goals = [goal({ name, event_id: 7 })];
	await render(() => expect(text()).toContain('Mazury Cup'));
	expect(rows()[0].querySelector('.name')!.getAttribute('title')).toBe(name);
	expect(rows()[0].querySelector('.meta')!.getAttribute('title')).toBe(
		'23 Mar 2027 · 12 weeks left · Mazury Cup'
	);
});

test('type and target share a row, as do deadline and event, with the unit in the field', async () => {
	// spec: goals / Goal dialog / Paired fields (layout itself checked in a browser)
	await render();
	await press('Add goal');
	const cells = [...document.querySelector('#goal-form')!.children];
	expect(cells.map((c) => c.firstElementChild!.textContent.trim() || c.textContent.trim())).toEqual(
		['Type', 'Target', 'Name', 'Deadline', 'Linked event']
	);
	expect(cells.map((c) => c.classList.contains('wide'))).toEqual([
		false,
		false,
		true,
		false,
		false
	]);
	expect(input('target').parentElement!.textContent.trim()).toBe('W');
});

test('a finish time is stored in seconds', async () => {
	// spec: goals / Goal dialog / Enter a finish time
	await render();
	await press('Add goal');
	await pick('Type', 'Race');
	expect(dialog()!.textContent).not.toContain('Now');
	await type('target', '1:45:00');
	await save();
	expect(sent[0].body).toMatchObject({ type: 'race', family: null, target_value: 6300 });
});

test('a finish time without hours is refused', async () => {
	// spec: goals / Goal dialog / Invalid finish time
	await render();
	await press('Add goal');
	await pick('Type', 'Race');
	await type('target', '1:45');
	await type('name', 'City Half');
	await press('Save');
	const described = input('target').getAttribute('aria-describedby')!;
	expect(document.getElementById(described)!.textContent).toBe('Enter a time as h:mm:ss');
	expect(dialog()).not.toBeNull();
	expect(sent).toEqual([]);
});

test('a race is stored without a target', async () => {
	// spec: goals / Goal dialog / Race without target
	await render();
	await press('Add goal');
	await pick('Type', 'Race');
	await type('name', 'City Half');
	await save();
	expect(sent[0].body).toMatchObject({ type: 'race', name: 'City Half', target_value: null });
});

test('a picked event sets the deadline, which stays editable', async () => {
	// spec: goals / Event sets the deadline / Pick an event, Change the deadline afterwards
	events = [{ ...event(8, 'City Half', '2027-05-16'), end_date: '2027-05-17' }];
	await render();
	await press('Add goal');
	await type('target', '280');
	await pick('Linked event', 'City Half');
	const deadline = () => dialog()!.querySelector<HTMLButtonElement>('.picker .fixed')!;
	expect(deadline().textContent.trim()).toBe('16 May 2027');
	expect(input('name').value).toBe('FTP 280'); // only a race is named after its event
	deadline().click();
	await tick();
	document.querySelector<HTMLButtonElement>('[data-date="2027-05-10"]')!.click();
	await tick();
	await save();
	expect(sent[0].body).toMatchObject({ event_id: 8, deadline: '2027-05-10' });
});

test('removing the event keeps the deadline', async () => {
	// spec: goals / Event sets the deadline / Remove the event
	events = [event(7, 'Spring race', '2027-04-01')];
	goals = [goal({ event_id: 7 })];
	await render(() => expect(text()).toContain('Spring race'));
	await open('FTP 280');
	await pick('Linked event', 'No event');
	await save();
	expect(sent[0].body).toMatchObject({ event_id: null, deadline: '2027-03-23' });
});

test('an unnamed race takes the name of its event', async () => {
	// spec: goals / Event sets the deadline / Race named after its event
	events = [event(8, 'City Half', '2027-05-16')];
	await render();
	await press('Add goal');
	await pick('Type', 'Race');
	await pick('Linked event', 'City Half');
	expect(input('name').value).toBe('City Half');
	await save();
	expect(sent[0].body).toMatchObject({ name: 'City Half', deadline: '2027-05-16' });
});

test('a typed name stays when an event is picked', async () => {
	// spec: goals / Event sets the deadline / Race named after its event (only an unedited name)
	events = [event(8, 'City Half', '2027-05-16'), event(9, 'Trail 10k', '2027-06-06')];
	await render();
	await press('Add goal');
	await pick('Type', 'Race');
	await pick('Linked event', 'City Half');
	await pick('Linked event', 'Trail 10k');
	expect(input('name').value).toBe('Trail 10k'); // follows while unedited
	await type('name', 'Sub 50');
	await pick('Linked event', 'City Half');
	await save();
	expect(sent[0].body).toMatchObject({ name: 'Sub 50', event_id: 8, deadline: '2027-05-16' });
});

test('clearing the finish time of a race removes its target', async () => {
	// spec: goals / Goal dialog / Race without target (editing)
	goals = [race()];
	await render();
	await open('City Half');
	expect(input('target').value).toBe('1:45:00');
	await type('target', '   ');
	await save();
	expect(sent[0].body).toMatchObject({ type: 'race', target_value: null });
});

const styles = (source: string) => source.replace(/\s+/g, ' ');

test('the target is larger than the current value under it', () => {
	// spec: goals / Goal rows / Row with progress (sizes are checked by hand)
	expect(styles(cardSource)).toMatch(/\.value \{[^}]*font-size: var\(--text-lg\);/);
});

test('the status choice spans the dialog in equal parts', async () => {
	// spec: goals / Goal dialog / Edit a goal (widths are checked by hand)
	await render();
	await open('FTP 280');
	const group = document.querySelector('[role=group][aria-label=Status]')!;
	expect(group.parentElement!.classList).toContain('status-toggle');
	expect(styles(dialogSource)).toMatch(
		/\.status-toggle :global\(\.track\) \{[^}]*grid-auto-columns: minmax\(0, 1fr\);/
	);
});

test('the finished button is as wide as the card and the list scrolls inside', async () => {
	// spec: goals / Finished goals / Show finished goals
	// spec: dashboard / Equal column heights / Many goals (structure; checked by hand)
	goals = [goal(), goal({ id: 2, status: 'dropped' })];
	await render();
	expect(button('Show finished (1)')!.parentElement!.classList).toContain('finished');
	expect(styles(cardSource)).toMatch(/ul \{[^}]*overflow-y: auto;[^}]*scrollbar-width: none;/);
});

test('a stored swim goal reads per 100 m and stays for swim when its status changes', async () => {
	// spec: goals / Pace goals are for running / Stored swim goal
	goals = [goal({ type: 'threshold_pace', name: 'Swim', family: 'swim', target_value: 1.25 })];
	await render();
	expect(rows()[0].querySelector('.value')!.textContent.replace(/\s+/g, ' ').trim()).toBe(
		'1:20 /100m'
	);
	await open('Swim');
	await press('Achieved');
	await save();
	expect(sent[0].body).toMatchObject({ family: 'swim', status: 'achieved', target_value: 1.25 });
});

test('below 1024 px the goals list has no inner scroll', () => {
	// spec: dashboard / Equal column heights / Many goals on a phone (structure; checked by hand)
	const [narrow, wide] = styles(cardSource).split('@media (min-width: 1024px)');
	expect(narrow).not.toMatch(/overflow-y|mask-image/);
	expect(wide).toContain('overflow-y: auto');
});

test('a weekly time goal shows the current value as a duration', async () => {
	// spec: goals / Goals card / Goal with progress
	goals = [goal({ type: 'weekly_time', target_value: 28800, current: 16452 })];
	await render();
	expect(rows()[0].querySelector('.now')!.textContent.replace(/\s+/g, ' ').trim()).toBe(
		'now 4 h 34 min'
	);
});

test('a row without a date has the name on the first line', async () => {
	// spec: goals / Goal rows / Row without progress
	goals = [goal({ deadline: null }), goal({ id: 2 })];
	await render();
	expect(rows().map((r) => r.querySelector('.goal')!.classList.contains('undated'))).toEqual([
		true,
		false
	]);
});

test('the goal dialog opens with no control focused', async () => {
	// spec: app-shell / No field is focused on opening / Open a dialog on a phone
	await render();
	await press('Add goal');
	expect(document.activeElement).toBe(dialog());
});

test('a save error sits by the footer, outside the scrolling body', async () => {
	// spec: app-shell / Dialogs on a phone (edge: a message after Save stays in view)
	await render();
	await press('Add goal');
	await type('target', '280');
	failing = true;
	await press('Save');
	await vi.waitFor(() => expect(document.querySelector('.actions .error')).not.toBeNull());
	expect(document.querySelector('dialog .body > .msg')).toBeNull();
});
