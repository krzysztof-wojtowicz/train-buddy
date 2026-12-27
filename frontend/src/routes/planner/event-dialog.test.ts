import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import EventDialog from '#lib/EventDialog.svelte';
import type { SeasonEvent } from '#lib/api.js';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<unknown>>(() =>
	Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ id: 1 }) })
);
const onsaved = vi.fn();
const oncancel = vi.fn();
let m: object | undefined;
const body = () =>
	JSON.parse(fetchMock.mock.calls[0][1]!.body as string) as Record<string, unknown>;

const open = (event: SeasonEvent | null, range = { from: '2027-09-05', to: '2027-09-05' }) => {
	m = mount(EventDialog as never, {
		target: document.body,
		props: { event, range, onsaved, oncancel }
	});
	flushSync();
};
const tick = async () => {
	for (let i = 0; i < 20; i++) await Promise.resolve();
	flushSync();
};
const q = <T extends Element>(s: string) => document.querySelector<T>(s)!;
const btn = (text: string) =>
	[...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
const type = (el: HTMLInputElement, v: string) => {
	el.value = v;
	el.dispatchEvent(new Event('input', { bubbles: true }));
};

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
	if (m) void unmount(m);
	m = undefined;
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
	fetchMock.mockClear();
	onsaved.mockClear();
	oncancel.mockClear();
});

const bieszczady: SeasonEvent = {
	id: 7,
	type: 'trip',
	name: 'Bieszczady',
	start_date: '2027-08-02',
	end_date: '2027-08-08',
	priority: null,
	note: ''
};

test('spec: planner / Adding and editing events / Create on one day (dialog side)', async () => {
	open(null);
	btn('Race').click();
	flushSync();
	btn('B').click();
	flushSync();
	type(q('input[name=name]'), 'Dycha');
	btn('Save').click();
	await tick();
	expect(fetchMock.mock.calls[0][0]).toBe('/api/season/events');
	expect(fetchMock.mock.calls[0][1]!.method).toBe('POST');
	expect(body()).toMatchObject({
		type: 'race',
		priority: 'B',
		name: 'Dycha',
		start_date: '2027-09-05',
		end_date: '2027-09-05'
	});
	expect(onsaved).toHaveBeenCalled();
});

test('spec: planner / Adding and editing events (priority is shown only for races)', () => {
	// priority is always laid out (no resize) and inert unless the kind is a race
	const prio = () => document.querySelector('.prio')!.hasAttribute('inert');
	open(null);
	expect(btn('Trip')).toBeTruthy();
	expect(document.querySelector('[aria-label="Priority"]')).not.toBeNull();
	expect(prio()).toBe(true);
	btn('Race').click();
	flushSync();
	expect(prio()).toBe(false);
	btn('Camp').click();
	flushSync();
	expect(prio()).toBe(true);
});

test('spec: planner / Adding and editing events / Edit and delete (dialog side): delete needs a confirming press', async () => {
	open(bieszczady, { from: '2027-08-02', to: '2027-08-08' });
	expect(q<HTMLInputElement>('input[name=name]').value).toBe('Bieszczady');
	btn('Delete').click();
	flushSync();
	expect(fetchMock).not.toHaveBeenCalled();
	btn('Confirm delete').click();
	await tick();
	expect(fetchMock.mock.calls[0][0]).toBe('/api/season/events/7');
	expect(fetchMock.mock.calls[0][1]!.method).toBe('DELETE');
	expect(onsaved).toHaveBeenCalled();
});

test('spec: planner / Adding and editing events (editing saves with PUT)', async () => {
	open(bieszczady);
	type(q('input[name=name]'), 'Tatry');
	btn('Save').click();
	await tick();
	expect(fetchMock.mock.calls[0][0]).toBe('/api/season/events/7');
	expect(fetchMock.mock.calls[0][1]!.method).toBe('PUT');
	expect(body()).toMatchObject({ name: 'Tatry', priority: null });
});

test('spec: planner / Adding and editing events (Escape closes without saving)', () => {
	open(null);
	q('dialog').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
	flushSync();
	expect(oncancel).toHaveBeenCalled();
	expect(fetchMock).not.toHaveBeenCalled();
});

test('a failed save shows the error and stays open', async () => {
	fetchMock.mockImplementationOnce(() =>
		Promise.resolve({
			ok: false,
			status: 422,
			json: () => Promise.resolve({ detail: 'bad dates' })
		})
	);
	open(null);
	type(q('input[name=name]'), 'x');
	btn('Save').click();
	await tick();
	expect(document.body.textContent).toContain('bad dates');
	expect(onsaved).not.toHaveBeenCalled();
});

test('closing after the first Delete press deletes nothing', () => {
	open(bieszczady);
	btn('Delete').click();
	flushSync();
	btn('Cancel').click();
	flushSync();
	expect(fetchMock).not.toHaveBeenCalled();
	expect(oncancel).toHaveBeenCalled();
});

test('spec: planner / Adding and editing events / Date picker above the name', () => {
	open(null);
	const form = q('#event-form');
	expect(form.querySelector('.picker')!.compareDocumentPosition(q('input[name=name]'))).toBe(
		Node.DOCUMENT_POSITION_FOLLOWING
	);
	q<HTMLElement>('.trigger').click();
	flushSync();
	expect(btn('Clear')).toBeUndefined();
});

test.each([
	['new event', null],
	['event with delete confirmation', bieszczady]
])('%s opens with no control focused', (_, event) => {
	// spec: app-shell / No field is focused on opening / Open a dialog on a phone
	open(event);
	expect(document.activeElement).toBe(q('dialog'));
});

test('a save error sits by the footer, outside the scrolling body', async () => {
	// spec: app-shell / Dialogs on a phone (edge: a message after Save stays in view)
	fetchMock.mockRejectedValueOnce(new Error('offline'));
	open(bieszczady);
	btn('Save').click();
	await tick();
	expect(q('.actions .error')).not.toBeNull();
	expect(document.querySelector('.body .error')).toBeNull();
});
