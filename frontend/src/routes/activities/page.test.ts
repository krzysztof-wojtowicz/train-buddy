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

type Item = { id: string; sport_key?: string };
const item = ({ id, sport_key = 'ride' }: Item) => ({
	id,
	name: `Act ${id}`,
	start_time: '2026-12-20T12:09:27Z',
	utc_offset_s: 3600,
	sport_key,
	distance_m: 28695,
	moving_time_s: 5054,
	elevation_gain_m: 77,
	avg_hr: 145,
	track: null,
	profile: [],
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
	expect(text).toContain('Act a');
	expect([...entries()[0].querySelectorAll('.num')].map((n) => n.textContent)).toEqual([
		'1',
		'24',
		'28.7',
		'42'
	]);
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

const BASE = '/api/activities?offset=0&limit=50';
const tick = (el: Element) => {
	(el as HTMLElement).click();
	flushSync();
};
const trigger = (label: string) =>
	[...document.querySelectorAll<HTMLElement>('button[aria-haspopup]')].find((b) =>
		b.textContent.includes(label)
	)!;
const option = (name: string, kind = 'sport') =>
	[...document.querySelectorAll<HTMLElement>(`[role=option].${kind}`)].find(
		(o) => o.textContent.trim() === name
	)!;
const listed = (u: string, ids: string[], sport_key = 'run') => {
	pages[u] = { items: ids.map((id) => item({ id, sport_key })), has_more: false };
};
const ready = async () => {
	await vi.waitFor(() => expect(trigger('All sports')).toBeDefined());
	await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/sports'));
};
const pick = async (name: string, from = 'All sports', kind = 'sport') => {
	tick(trigger(from));
	await vi.waitFor(() => expect(option(name, kind)).toBeDefined());
	tick(option(name, kind));
};

test('pick a sport', async () => {
	// spec: activity-log / Sport filter picker / Pick a sport; Activities screen / Filter on screen
	pages[BASE] = {
		items: [item({ id: 'a' }), item({ id: 'b', sport_key: 'run' })],
		has_more: false
	};
	listed(`${BASE}&sport=run`, ['b']);
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(2));
	await ready();
	await pick('Run');
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect(entries()[0].textContent).toContain('Act b');
	expect(trigger('Run').textContent).toContain('Run');
	expect(nav.goto).toHaveBeenCalledWith('/activities?sport=run', { replace: true, shallow: true });
});

test('pick a family, then back to all', async () => {
	// spec: activity-log / Sport filter picker / Pick a family, Back to all
	pages[BASE] = { items: [item({ id: 'a' })], has_more: false };
	listed(`${BASE}&family=run`, ['b']);
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	await ready();
	await pick('Run', 'All sports', 'family');
	await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledWith(`${BASE}&family=run`));
	await pick('All sports', 'Run', 'all');
	await vi.waitFor(() => expect(fetchMock.mock.calls.at(-1)![0]).toBe(BASE));
});

test('pick a date range and clear it', async () => {
	// spec: activity-log / Date range and name filters on screen / Pick a date range, Clear the range
	pages[BASE] = { items: [item({ id: 'a' })], has_more: false };
	listed(`${BASE}&from=2026-12-01&to=2026-12-07`, ['b']);
	url.current = new URL('http://x/activities?from=2026-12-01&to=2026-12-07');
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect(entries()[0].textContent).toContain('Act b');
	tick(document.querySelector('.trigger')!);
	await vi.waitFor(() => expect(document.querySelector('.pop')).not.toBeNull());
	tick([...document.querySelectorAll('.pop button')].find((b) => b.textContent === 'Clear')!);
	await vi.waitFor(() => expect(entries()[0].textContent).toContain('Act a'));
});

test('date and sport pickers share one wrapper', async () => {
	// spec: activity-log / Date range and name filters on screen / Filter bar on a phone (structure)
	pages[BASE] = { items: [], has_more: false };
	render();
	await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
	expect(document.querySelectorAll('.pickers .trigger')).toHaveLength(2);
	expect(document.querySelector('.pickers input')).toBeNull();
});

test('pick two days in the picker', async () => {
	// spec: activity-log / Date range and name filters on screen / Pick a date range
	pages[BASE] = { items: [], has_more: false };
	listed(`${BASE}&from=2026-12-01&to=2026-12-07`, ['b']);
	url.current = new URL('http://x/activities?from=2026-12-01&to=2026-12-01');
	render();
	await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
	tick(document.querySelector('.trigger')!);
	await vi.waitFor(() => expect(document.querySelector('[data-date="2026-12-07"]')).not.toBeNull());
	tick(document.querySelector('[data-date="2026-12-01"]')!);
	tick(document.querySelector('[data-date="2026-12-07"]')!);
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
});

test('search by name, debounced', async () => {
	// spec: activity-log / Date range and name filters on screen / Search by name
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	try {
		pages[BASE] = { items: [item({ id: 'a' })], has_more: false };
		listed(`${BASE}&q=tempo`, ['b']);
		render();
		await vi.waitFor(() => expect(entries()).toHaveLength(1));
		const input = document.querySelector<HTMLInputElement>('input[type=search]')!;
		input.value = 'tempo';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		vi.advanceTimersByTime(200);
		expect(fetchMock).not.toHaveBeenCalledWith(`${BASE}&q=tempo`);
		vi.advanceTimersByTime(60);
		flushSync();
		await vi.waitFor(() => expect(entries()[0].textContent).toContain('Act b'));
	} finally {
		vi.useRealTimers();
	}
});

test('reload keeps filters', async () => {
	// spec: activity-log / Filters kept in the URL / Reload keeps filters
	url.current = new URL('http://x/activities?q=tempo&family=run');
	listed(`${BASE}&q=tempo&family=run`, ['b']);
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect(document.querySelector<HTMLInputElement>('input[type=search]')!.value).toBe('tempo');
	expect(nav.goto).not.toHaveBeenCalled();
});

test('clearing a filter writes the bare URL again', async () => {
	// spec: activity-log / Filters kept in the URL (Back to all, Clear filters)
	pages[BASE] = { items: [item({ id: 'a' })], has_more: false };
	listed(`${BASE}&sport=run`, ['b']);
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	await ready();
	await pick('Run');
	await vi.waitFor(() => expect(entries()[0].textContent).toContain('Act b'));
	await pick('All sports', 'Run', 'all');
	await vi.waitFor(() => expect(entries()[0].textContent).toContain('Act a'));
	expect(nav.goto).toHaveBeenLastCalledWith('/activities', { replace: true, shallow: true });
});

test('no match offers to clear the filters', async () => {
	// spec: activity-log / Activities screen / No match
	url.current = new URL('http://x/activities?q=zzz');
	pages[`${BASE}&q=zzz`] = { items: [], has_more: false };
	pages[BASE] = { items: [item({ id: 'a' })], has_more: false };
	render();
	await vi.waitFor(() => expect(document.body.textContent).toContain('No activity matches'));
	tick([...document.querySelectorAll('button')].find((b) => b.textContent === 'Clear filters')!);
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect(document.querySelector<HTMLInputElement>('input[type=search]')!.value).toBe('');
});

test('missing feedback marked', async () => {
	// spec: activity-log / Activities screen / No feedback marker
	pages['/api/activities?offset=0&limit=50'] = { items: [item({ id: 'a' })], has_more: false };
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect(entries()[0].textContent).not.toContain('no feedback');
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
	expect(entries()[0].textContent).toMatch(/42\s*HR/);
});

test('no load shown in the list', async () => {
	// spec: activity-log / Training load on the activity screens / No load shown
	pages['/api/activities?offset=0&limit=50'] = {
		items: [{ ...item({ id: 'a' }), load: 0, load_method: 'none' }],
		has_more: false
	};
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect([...entries()[0].querySelectorAll('.num')].map((n) => n.textContent)).toEqual([
		'1',
		'24',
		'28.7'
	]);
	expect(entries()[0].textContent).not.toContain('HR');
});

test('numbers sit in .num with units outside', async () => {
	// spec: app-shell / Typography / Numbers align in columns
	pages['/api/activities?offset=0&limit=50'] = { items: [item({ id: 'a' })], has_more: false };
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	const nums = [...entries()[0].querySelectorAll('.num')].map((n) => n.textContent);
	expect(nums).toEqual(['1', '24', '28.7', '42']);
});

test('stale response of a previous filter is ignored', async () => {
	// spec: activity-log / Activities screen / Filter on screen (stale-response guard, design D11)
	let release!: () => void;
	let read = false;
	const base = fetchMock.getMockImplementation()!;
	fetchMock.mockImplementation((u: string) =>
		u === BASE
			? new Promise((r) => {
					release = () =>
						r({
							ok: true,
							json: () => {
								read = true;
								return Promise.resolve({ items: [item({ id: 'old' })], has_more: false });
							}
						});
				})
			: base(u)
	);
	listed(`${BASE}&sport=run`, ['fresh']);
	render();
	await ready();
	await pick('Run');
	await vi.waitFor(() => expect(entries()[0]?.textContent).toContain('Act fresh'));
	release();
	await vi.waitFor(() => expect(read).toBe(true));
	for (let i = 0; i < 5; i++) await Promise.resolve(); // let the stale handler run
	expect(entries().map((e) => e.textContent)).toHaveLength(1);
	expect(entries()[0].textContent).toContain('Act fresh');
	fetchMock.mockImplementation(base);
});

test('rapid typing sends one request and writes q to the URL', async () => {
	// spec: activity-log / Date range and name filters on screen / Search by name (debounce)
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	try {
		pages[BASE] = { items: [item({ id: 'a' })], has_more: false };
		listed(`${BASE}&q=ab`, ['b']);
		render();
		await vi.waitFor(() => expect(entries()).toHaveLength(1));
		const input = document.querySelector<HTMLInputElement>('input[type=search]')!;
		for (const v of ['a', 'ab']) {
			input.value = v;
			input.dispatchEvent(new Event('input', { bubbles: true }));
			vi.advanceTimersByTime(200);
		}
		vi.advanceTimersByTime(60);
		flushSync();
		await vi.waitFor(() => expect(entries()[0].textContent).toContain('Act b'));
		expect(fetchMock.mock.calls.filter(([u]) => String(u).includes('q=')).map(([u]) => u)).toEqual([
			`${BASE}&q=ab`
		]);
		expect(nav.goto).toHaveBeenCalledWith('/activities?q=ab', { replace: true, shallow: true });
	} finally {
		vi.useRealTimers();
	}
});

const placeholders = () => document.querySelectorAll('li .skeleton').length;
const tiles = (n: number) =>
	vi.waitFor(() => expect(document.querySelectorAll('li > .tile-skeleton')).toHaveLength(n));
// a page that arrives when release() is called; the fetch stub adopts the promise as the body
const held = (body: unknown) => {
	let release!: () => void;
	const page = new Promise((r) => (release = () => r(body)));
	return { page: page as unknown as (typeof pages)[string], release };
};

test('six placeholder tiles before the first page', async () => {
	// spec: app-shell / Skeleton placeholders / Activities first page loading
	const first = held({ items: [item({ id: 'a' })], has_more: false });
	pages[BASE] = first.page;
	render();
	await tiles(6);
	first.release();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect(placeholders()).toBe(0);
});

test('three placeholder tiles below the list while loading more', async () => {
	// spec: app-shell / Skeleton placeholders / Loading more activities
	pages[BASE] = { items: [item({ id: 'a' })], has_more: true };
	const next = held({ items: [item({ id: 'b' })], has_more: false });
	pages['/api/activities?offset=1&limit=50'] = next.page;
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	flushSync();
	scrollToEnd();
	await tiles(3);
	expect(entries()).toHaveLength(1); // the list stays on screen
	next.release();
	await vi.waitFor(() => expect(entries()).toHaveLength(2));
	expect(placeholders()).toBe(0);
});

test('placeholders give way to the error when the list fails', async () => {
	// spec: app-shell / Content replaces its placeholder / Load fails
	const down = Promise.reject(new Error('down'));
	down.catch(() => {});
	pages[BASE] = down as unknown as (typeof pages)[string];
	render();
	await vi.waitFor(() => expect(document.body.textContent).toContain('Could not load activities'));
	expect(placeholders()).toBe(0);
});

const type = async (value: string) => {
	const input = document.querySelector<HTMLInputElement>('input[type=search]')!;
	input.value = value;
	input.dispatchEvent(new Event('input', { bubbles: true }));
	await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledWith(`${BASE}&q=${value}`));
};

test('typing a search keeps the old tiles until the results replace them', async () => {
	// spec: activity-log / Filter results replace the list / Typing a search
	pages[BASE] = { items: [item({ id: 'a' }), item({ id: 'c' })], has_more: false };
	const found = held({ items: [item({ id: 'b' })], has_more: false });
	pages[`${BASE}&q=tempo`] = found.page;
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(2));
	await type('tempo');
	expect(entries()).toHaveLength(2);
	expect(placeholders()).toBe(0);
	found.release();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect(entries()[0].textContent).toContain('Act b');
});

test('a filter with no results keeps the list until the empty message replaces it', async () => {
	// spec: activity-log / Filter results replace the list / Filter with no results
	pages[BASE] = { items: [item({ id: 'a' })], has_more: false };
	const none = held({ items: [], has_more: false });
	pages[`${BASE}&q=zzz`] = none.page;
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	await type('zzz');
	expect(entries()).toHaveLength(1);
	expect(document.body.textContent).not.toContain('No activity matches');
	none.release();
	await vi.waitFor(() => expect(document.body.textContent).toContain('No activity matches'));
	expect(entries()).toHaveLength(0);
});

test('the list shows no missing feedback text', async () => {
	// spec: dashboard / Last activity card / Feedback not set (only the Dashboard card says so)
	pages['/api/activities?offset=0&limit=50'] = { items: [item({ id: 'a' })], has_more: false };
	render();
	await vi.waitFor(() => expect(entries()).toHaveLength(1));
	expect(document.body.textContent).not.toContain('RPE and feel not set');
});
