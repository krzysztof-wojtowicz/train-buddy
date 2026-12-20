import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

const nav = vi.hoisted(() => ({ goto: vi.fn(() => Promise.resolve()) }));
const url = vi.hoisted(() => ({ current: new URL('http://x/activities') }));
vi.mock('$app/navigation', () => nav);
vi.mock('$app/state', () => ({
	page: {
		get url() {
			return url.current;
		}
	}
}));

import Page from './+page.svelte';

type Item = { id: string; has_feedback?: boolean; sport_key?: string };
const item = ({ id, has_feedback = true, sport_key = 'ride' }: Item) => ({
	id,
	name: `Act ${id}`,
	start_time: '2026-12-20T12:09:27Z',
	utc_offset_s: 3600,
	sport_key,
	distance_m: 28695,
	moving_time_s: 5054,
	elevation_gain_m: 77,
	avg_hr: 145,
	has_feedback,
	load: 42,
	load_method: 'hr'
});
const SPORTS = [
	{ key: 'ride', name: 'Ride', family: 'ride', has_gps: true, indoor: false },
	{ key: 'run', name: 'Run', family: 'run', has_gps: true, indoor: false }
];

let observers: { cb: IntersectionObserverCallback }[] = [];
let mounted: object[] = [];
const pages: Record<string, { items: ReturnType<typeof item>[]; has_more: boolean }> = {};
const fetchMock = vi.fn((u: string) => {
	const body = u === '/api/sports' ? SPORTS : pages[u];
	if (!body) throw new Error(`unexpected ${u}`);
	return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
});

beforeEach(() => {
	url.current = new URL('http://x/activities');
	observers = [];
	vi.stubGlobal('fetch', fetchMock);
	vi.stubGlobal(
		'IntersectionObserver',
		class {
			constructor(public cb: IntersectionObserverCallback) {
				observers.push(this);
			}
			observe() {}
			disconnect() {}
		}
	);
});
afterEach(() => {
	mounted.forEach((m) => void unmount(m));
	mounted = [];
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
	fetchMock.mockClear();
	nav.goto.mockClear();
});

const render = () => mounted.push(mount(Page, { target: document.body }));
const entries = () => [...document.querySelectorAll('li a')];
const scrollToEnd = () =>
	observers.at(-1)!.cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as never);

test('browse the list', async () => {
	// spec: activity-log / Activities screen / Browse the list
	pages['/api/activities?offset=0&limit=50'] = { items: [item({ id: 'a' })], has_more: false };
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	const text = entries()[0].textContent.replaceAll('\u00a0', ' ');
	expect(text).toContain('20 Dec 2026');
	expect(text).toContain('13:09');
	expect(text).toContain('Act a');
	expect(text).toContain('Ride');
	expect(text).toContain('28.7 km');
	expect(text).toContain('1 h 24 min');
});

test('open detail: entries link to the detail route', async () => {
	// spec: activity-log / Activity detail screen / Open detail (link)
	pages['/api/activities?offset=0&limit=50'] = { items: [item({ id: 'i42' })], has_more: false };
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect(entries()[0].getAttribute('href')).toBe('/activities/i42');
});

test('load more when the end of the list is reached', async () => {
	// spec: activity-log / Activities screen / Load more
	pages['/api/activities?offset=0&limit=50'] = { items: [item({ id: 'a' })], has_more: true };
	pages['/api/activities?offset=1&limit=50'] = {
		items: [item({ id: 'a' }), item({ id: 'b' })],
		has_more: false
	};
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	flushSync();
	scrollToEnd();
	await vi.waitFor(() => expect(entries()).toHaveLength(2)); // 'a' deduplicated
	expect(document.querySelector('.sentinel')).toBeNull();
});

test('filter on screen', async () => {
	// spec: activity-log / Activities screen / Filter on screen
	pages['/api/activities?offset=0&limit=50'] = {
		items: [item({ id: 'a' }), item({ id: 'b', sport_key: 'run' })],
		has_more: false
	};
	pages['/api/activities?offset=0&limit=50&sport=run'] = {
		items: [item({ id: 'b', sport_key: 'run' })],
		has_more: false
	};
	render();
	await vi.waitFor(() => expect(document.querySelectorAll('option')).toHaveLength(3));
	await vi.waitFor(() => expect(entries()).toHaveLength(2));
	const select = document.querySelector('select')!;
	select.value = 'run';
	select.dispatchEvent(new Event('change', { bubbles: true }));
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect(entries()[0].textContent).toContain('Act b');
	expect(nav.goto).toHaveBeenCalledWith('/activities?sport=run', { replace: true, shallow: true });
});

test('filter is restored from the URL', async () => {
	// spec: activity-log / Activities screen / Filter on screen (back navigation)
	url.current = new URL('http://x/activities?sport=run');
	pages['/api/activities?offset=0&limit=50&sport=run'] = { items: [], has_more: false };
	render();
	await vi.waitFor(() =>
		expect(fetchMock).toHaveBeenCalledWith('/api/activities?offset=0&limit=50&sport=run')
	);
});

test('missing feedback marked', async () => {
	// spec: activity-log / Activities screen / Missing feedback marked
	pages['/api/activities?offset=0&limit=50'] = {
		items: [item({ id: 'a', has_feedback: false }), item({ id: 'b' })],
		has_more: false
	};
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(2));
	expect(entries()[0].textContent).toContain('no feedback');
	expect(entries()[1].textContent).not.toContain('no feedback');
});

test('no activities', async () => {
	// spec: activity-log / Activities screen / No activities
	pages['/api/activities?offset=0&limit=50'] = { items: [], has_more: false };
	render();
	await vi.waitFor(() => expect(document.body.textContent).toContain('No activities yet'));
	expect(document.querySelector('a[href="/settings"]')).not.toBeNull();
});

test('load shown in the list', async () => {
	// spec: activity-log / Training load on the activity screens / Load shown in the list
	pages['/api/activities?offset=0&limit=50'] = { items: [item({ id: 'a' })], has_more: false };
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect(entries()[0].textContent).toContain('Load 42 HR');
});

test('no load shown in the list', async () => {
	// spec: activity-log / Training load on the activity screens / No load shown
	pages['/api/activities?offset=0&limit=50'] = {
		items: [{ ...item({ id: 'a' }), load: 0, load_method: 'none' }],
		has_more: false
	};
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect(entries()[0].textContent).not.toContain('Load');
});

test('numbers sit in .num with units outside', async () => {
	// spec: app-shell / Typography / Numbers align in columns
	pages['/api/activities?offset=0&limit=50'] = { items: [item({ id: 'a' })], has_more: false };
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	const nums = [...entries()[0].querySelectorAll('.num')].map((n) => n.textContent);
	expect(nums).toEqual(['28.7', '1', '24']);
});
